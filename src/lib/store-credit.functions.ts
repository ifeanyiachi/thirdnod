import { createServerFn } from '@tanstack/react-start'
import { eq, desc, sql, and, isNull, asc, inArray } from 'drizzle-orm'
import { db } from './db'
import {
  storeCreditWallets,
  storeCreditTransactions,
  platformSettings,
  products,
  productImages,
  orders,
  orderItems,
  payments,
} from './db/schema'
import { ensureSession } from './auth.functions'
import { writeAuditLog } from './audit'
import { ORDER_HOLD_MS } from './order-hold'
import {
  configuredPaymentProviderId,
  initializePaymentCheckout,
} from './payment-provider'

export const getWallet = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const [wallet] = await db
      .select()
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.userId, session.user.id))
      .limit(1)
    return wallet ?? null
  },
)

export const getOrCreateWallet = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const [existing] = await db
      .select()
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.userId, session.user.id))
      .limit(1)
    if (existing) return existing

    const [wallet] = await db
      .insert(storeCreditWallets)
      .values({ userId: session.user.id })
      .onConflictDoNothing()
      .returning()

    if (wallet) return wallet

    const [raced] = await db
      .select()
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.userId, session.user.id))
      .limit(1)
    return raced!
  },
)

async function getMaxBalance(client: Pick<typeof db, 'select'>): Promise<number> {
  const [setting] = await client
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, 'store_credit_max_balance'))
    .limit(1)
  const val = setting?.value as { amount?: number } | undefined
  return val?.amount ?? 500_000
}

export type CreditWalletParams = {
  userId: string
  amount: number
  txType:
    | 'purchase_self'
    | 'gift_claimed'
    | 'refund'
    | 'admin_adjustment'
  referenceType?: string
  referenceId?: string
  description?: string
}

type WalletDbClient = Pick<typeof db, 'select' | 'insert' | 'update'>

async function findExistingTransaction(
  client: WalletDbClient,
  params: {
    referenceType?: string
    referenceId?: string
    txType:
      | 'purchase_self'
      | 'gift_claimed'
      | 'refund'
      | 'admin_adjustment'
      | 'checkout_spend'
      | 'expired'
  },
) {
  if (!params.referenceType || !params.referenceId) return null

  const [existing] = await client
    .select()
    .from(storeCreditTransactions)
    .where(
      and(
        eq(storeCreditTransactions.referenceType, params.referenceType),
        eq(storeCreditTransactions.referenceId, params.referenceId),
        eq(storeCreditTransactions.type, params.txType),
      ),
    )
    .limit(1)

  return existing ?? null
}

async function creditWalletWithClient(
  client: WalletDbClient,
  params: CreditWalletParams,
) {
  const { userId, amount, txType, referenceType, referenceId, description } =
    params
  if (amount <= 0) throw new Error('Credit amount must be positive')

  const maxBalance = await getMaxBalance(client)

  const existing = await findExistingTransaction(client, params)
  if (existing) {
    const [wallet] = await client
      .select()
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.id, existing.walletId))
      .limit(1)

    return {
      wallet: { id: existing.walletId, balance: Number(wallet?.balance ?? existing.balanceAfter) },
      transaction: existing,
    }
  }

  const [wallet] = await client
    .select()
    .from(storeCreditWallets)
    .where(eq(storeCreditWallets.userId, userId))
    .for('update')

  let walletId: string
  let currentBalance: number

  if (!wallet) {
    const [created] = await client
      .insert(storeCreditWallets)
      .values({ userId })
      .onConflictDoNothing()
      .returning()
    if (created) {
      walletId = created.id
      currentBalance = 0
    } else {
      const [racedWallet] = await client
        .select()
        .from(storeCreditWallets)
        .where(eq(storeCreditWallets.userId, userId))
        .for('update')
      if (!racedWallet) throw new Error('Failed to create wallet')
      walletId = racedWallet.id
      currentBalance = Number(racedWallet.balance)
    }
  } else {
    walletId = wallet.id
    currentBalance = Number(wallet.balance)
  }

  // A concurrent replay waits on the wallet lock. Re-check the idempotency
  // reference after acquiring it before changing the balance.
  const lockedExisting = await findExistingTransaction(client, params)
  if (lockedExisting) {
    return {
      wallet: { id: lockedExisting.walletId, balance: Number(lockedExisting.balanceAfter) },
      transaction: lockedExisting,
    }
  }

  const newBalance = currentBalance + amount
  // Money that was already theirs always fits: refusing it would leave its order stuck.
  if (newBalance > maxBalance && txType !== 'refund') {
    throw new Error(
      `Would exceed maximum wallet balance of ₦${maxBalance.toLocaleString()}. Current: ₦${currentBalance.toLocaleString()}, attempted credit: ₦${amount.toLocaleString()}`,
    )
  }

  await client
    .update(storeCreditWallets)
    .set({
      balance: String(newBalance),
      updatedAt: new Date(),
    })
    .where(eq(storeCreditWallets.id, walletId))

  const expiresAt = new Date()
  expiresAt.setFullYear(expiresAt.getFullYear() + 1)

  const [txRecord] = await client
    .insert(storeCreditTransactions)
    .values({
      walletId,
      type: txType,
      amount: String(amount),
      balanceAfter: String(newBalance),
      referenceType,
      referenceId,
      description,
      expiresAt,
    })
    .returning()

  return { wallet: { id: walletId, balance: newBalance }, transaction: txRecord! }
}

export async function creditWalletInTransaction(
  tx: WalletDbClient,
  params: CreditWalletParams,
) {
  return creditWalletWithClient(tx, params)
}

export async function creditWallet(params: CreditWalletParams) {
  const result = await db.transaction(async (tx) =>
    creditWalletWithClient(tx, params),
  )

  await writeAuditLog({
    actorUserId: params.userId,
    action: 'wallet.credited',
    resourceType: 'store_credit_wallet',
    resourceId: result.wallet.id,
    metadata: {
      amount: params.amount,
      transactionId: result.transaction.id,
      transactionType: params.txType,
      referenceType: params.referenceType ?? null,
      referenceId: params.referenceId ?? null,
    },
  }).catch((error) => console.error('[wallet.audit]', error))

  const { scheduleEvent } = await import('./event-queue')
  await scheduleEvent('credit_expiry', result.transaction.expiresAt!, {
    transactionId: result.transaction.id,
    dedupeKey: result.transaction.id,
  }, 3, result.transaction.id).catch(() => {})

  return result
}

export type DebitWalletParams = {
  userId: string
  amount: number
  txType: 'checkout_spend' | 'expired' | 'admin_adjustment'
  referenceType?: string
  referenceId?: string
  description?: string
}

type DebitClient = Pick<typeof db, 'select' | 'insert' | 'update'>

async function debitWalletWithClient(client: DebitClient, params: DebitWalletParams) {
  const { userId, amount, txType, referenceType, referenceId, description } =
    params
  if (amount <= 0) throw new Error('Debit amount must be positive')

  const existing = await findExistingTransaction(client, {
    referenceType,
    referenceId,
    txType,
  })
  if (existing) {
    return {
      wallet: { id: existing.walletId, balance: Number(existing.balanceAfter) },
      transaction: existing,
    }
  }

  const [wallet] = await client
    .select()
    .from(storeCreditWallets)
    .where(eq(storeCreditWallets.userId, userId))
    .for('update')

  if (!wallet) throw new Error('Wallet not found')

  const lockedExisting = await findExistingTransaction(client, {
    referenceType,
    referenceId,
    txType,
  })
  if (lockedExisting) {
    return {
      wallet: { id: lockedExisting.walletId, balance: Number(lockedExisting.balanceAfter) },
      transaction: lockedExisting,
    }
  }

  const currentBalance = Number(wallet.balance)
  if (currentBalance < amount) {
    throw new Error(
      `Insufficient balance. Available: ₦${currentBalance.toLocaleString()}, attempted debit: ₦${amount.toLocaleString()}`,
    )
  }

  const newBalance = currentBalance - amount

  await client
    .update(storeCreditWallets)
    .set({
      balance: String(newBalance),
      updatedAt: new Date(),
    })
    .where(eq(storeCreditWallets.id, wallet.id))

  const [txRecord] = await client
    .insert(storeCreditTransactions)
    .values({
      walletId: wallet.id,
      type: txType,
      amount: String(-amount),
      balanceAfter: String(newBalance),
      referenceType,
      referenceId,
      description,
    })
    .returning()

  return { wallet: { id: wallet.id, balance: newBalance }, transaction: txRecord! }
}

export async function debitWalletInTransaction(tx: DebitClient, params: DebitWalletParams) {
  return debitWalletWithClient(tx, params)
}

export async function debitWallet(params: DebitWalletParams) {
  const result = await db.transaction(async (tx) => debitWalletWithClient(tx, params))

  await writeAuditLog({
    actorUserId: params.userId,
    action: 'wallet.debited',
    resourceType: 'store_credit_wallet',
    resourceId: result.wallet.id,
    metadata: {
      amount: params.amount,
      transactionId: result.transaction.id,
      transactionType: params.txType,
      referenceType: params.referenceType ?? null,
      referenceId: params.referenceId ?? null,
    },
  }).catch((error) => console.error('[wallet.audit]', error))

  return result
}

export const getWalletTransactions = createServerFn({ method: 'GET' })
  .inputValidator(
    (input: unknown) => input as { page?: number; pageSize?: number },
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const page = data.page ?? 1
    const pageSize = Math.min(data.pageSize ?? 20, 50)
    const offset = (page - 1) * pageSize

    const [wallet] = await db
      .select({ id: storeCreditWallets.id })
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.userId, session.user.id))
      .limit(1)

    if (!wallet) {
      return { transactions: [], total: 0, page, pageSize }
    }

    const [countResult] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(storeCreditTransactions)
      .where(eq(storeCreditTransactions.walletId, wallet.id))

    const transactions = await db
      .select()
      .from(storeCreditTransactions)
      .where(eq(storeCreditTransactions.walletId, wallet.id))
      .orderBy(desc(storeCreditTransactions.createdAt))
      .limit(pageSize)
      .offset(offset)

    return {
      transactions,
      total: countResult?.count ?? 0,
      page,
      pageSize,
    }
  })

export const getDepositProducts = createServerFn({ method: 'GET' }).handler(
  async () => {
    await ensureSession()

    const rows = await db
      .select({
        id: products.id,
        name: products.name,
        basePrice: products.basePrice,
        isCustomAmount: products.isCustomAmount,
        customAmountMax: products.customAmountMax,
      })
      .from(products)
      .where(
        and(
          eq(products.productType, 'store_credit'),
          eq(products.status, 'active'),
          isNull(products.deletedAt),
        ),
      )
      .orderBy(asc(products.displayOrder), desc(products.createdAt))

    const ids = rows.map((r) => r.id)
    if (ids.length === 0) return []

    const images = await db
      .select({
        productId: productImages.productId,
        imageUrl: productImages.imageUrl,
      })
      .from(productImages)
      .where(
        and(
          inArray(productImages.productId, ids),
          eq(productImages.isPrimary, true),
        ),
      )

    const imageMap = new Map(images.map((i) => [i.productId, i.imageUrl]))
    return rows.map((r) => ({
      ...r,
      imageUrl: imageMap.get(r.id) ?? null,
    }))
  },
)

function generateOrderNumber() {
  const now = new Date()
  const y = now.getFullYear().toString().slice(-2)
  const m = (now.getMonth() + 1).toString().padStart(2, '0')
  const d = now.getDate().toString().padStart(2, '0')
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  const rand = Array.from(bytes)
    .map((b) => b.toString(36))
    .join('')
    .slice(0, 8)
    .toUpperCase()
  return `TN-${y}${m}${d}-${rand}`
}

export const createSelfDeposit = createServerFn({ method: 'POST' })
  .inputValidator(
    (input: unknown) =>
      input as { productId: string; customAmount?: number },
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [product] = await db
      .select({
        id: products.id,
        name: products.name,
        basePrice: products.basePrice,
        productType: products.productType,
        isCustomAmount: products.isCustomAmount,
        customAmountMax: products.customAmountMax,
        status: products.status,
      })
      .from(products)
      .where(
        and(
          eq(products.id, data.productId),
          eq(products.productType, 'store_credit'),
          eq(products.status, 'active'),
          isNull(products.deletedAt),
        ),
      )
      .limit(1)

    if (!product) throw new Error('Store credit product not found')

    let amount: number
    if (product.isCustomAmount) {
      if (typeof data.customAmount !== 'number' || !Number.isFinite(data.customAmount)) {
        throw new Error('Please enter a valid amount')
      }
      if (
        product.customAmountMax &&
        data.customAmount > Number(product.customAmountMax)
      ) {
        throw new Error(
          `Amount exceeds maximum of ₦${Number(product.customAmountMax).toLocaleString()}`,
        )
      }
      if (data.customAmount <= 0) throw new Error('Amount must be positive')
      amount = data.customAmount
    } else {
      amount = Number(product.basePrice)
    }

    const orderNumber = generateOrderNumber()

    const result = await db.transaction(async (tx) => {
      const [order] = await tx
        .insert(orders)
        .values({
          userId,
          orderNumber,
          subtotal: amount.toFixed(2),
          shippingCost: '0.00',
          discountAmount: '0.00',
          total: amount.toFixed(2),
          currencyCode: 'NGN',
          status: 'pending',
          paymentStatus: 'pending',
        })
        .returning({ id: orders.id, orderNumber: orders.orderNumber })

      if (!order) throw new Error('Failed to create deposit order')

      await tx.insert(orderItems).values({
        orderId: order.id,
        itemType: 'store_credit',
        productId: product.id,
        storeCreditAmount: amount.toFixed(2),
        quantity: 1,
        unitPrice: amount.toFixed(2),
        totalPrice: amount.toFixed(2),
        fulfillmentStatus: 'pending',
      })

      const [payment] = await tx.insert(payments).values({
        orderId: order.id,
        userId,
        provider: configuredPaymentProviderId(),
        amount: amount.toFixed(2),
        currencyCode: 'NGN',
        status: 'pending',
      }).returning({ id: payments.id })

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentId: payment?.id ?? null,
        amount: amount.toFixed(2),
      }
    })

    if (!result.paymentId) throw new Error('Payment record was not created')
    const { scheduleEvent } = await import('./event-queue')
    await scheduleEvent('stale_order_check', new Date(Date.now() + ORDER_HOLD_MS), {
      orderId: result.orderId,
      dedupeKey: result.orderId,
    }, 3, result.orderId).catch(() => {})

    const { env } = await import('./env')
    const checkout = await initializePaymentCheckout({
      paymentId: result.paymentId,
      orderId: result.orderId,
      amount: result.amount,
      currency: 'NGN',
      customerEmail: session.user.email,
      returnUrl: `${env.APP_URL}/shop/order/${result.orderId}`,
      cancelUrl: `${env.APP_URL}/wallet`,
      metadata: {
        purpose: 'wallet_deposit',
        isSelfDeposit: 'true',
      },
    })

    return { ...result, checkoutUrl: checkout.checkoutUrl }
  })
