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

async function getMaxBalance(): Promise<number> {
  const [setting] = await db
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

export async function creditWallet(params: CreditWalletParams) {
  const { userId, amount, txType, referenceType, referenceId, description } =
    params
  if (amount <= 0) throw new Error('Credit amount must be positive')

  const maxBalance = await getMaxBalance()

  const result = await db.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.userId, userId))
      .for('update')

    let walletId: string
    let currentBalance: number

    if (!wallet) {
      const [created] = await tx
        .insert(storeCreditWallets)
        .values({ userId })
        .returning()
      walletId = created!.id
      currentBalance = 0
    } else {
      walletId = wallet.id
      currentBalance = Number(wallet.balance)
    }

    const newBalance = currentBalance + amount
    if (newBalance > maxBalance) {
      throw new Error(
        `Would exceed maximum wallet balance of ₦${maxBalance.toLocaleString()}. Current: ₦${currentBalance.toLocaleString()}, attempted credit: ₦${amount.toLocaleString()}`,
      )
    }

    await tx
      .update(storeCreditWallets)
      .set({
        balance: String(newBalance),
        updatedAt: new Date(),
      })
      .where(eq(storeCreditWallets.id, walletId))

    const expiresAt = new Date()
    expiresAt.setFullYear(expiresAt.getFullYear() + 1)

    const [txRecord] = await tx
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
  })

  const { scheduleEvent } = await import('./event-queue')
  await scheduleEvent('credit_expiry', result.transaction.expiresAt!, {
    transactionId: result.transaction.id,
    dedupeKey: result.transaction.id,
  }).catch(() => {})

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

export async function debitWallet(params: DebitWalletParams) {
  const { userId, amount, txType, referenceType, referenceId, description } =
    params
  if (amount <= 0) throw new Error('Debit amount must be positive')

  return await db.transaction(async (tx) => {
    const [wallet] = await tx
      .select()
      .from(storeCreditWallets)
      .where(eq(storeCreditWallets.userId, userId))
      .for('update')

    if (!wallet) throw new Error('Wallet not found')

    const currentBalance = Number(wallet.balance)
    if (currentBalance < amount) {
      throw new Error(
        `Insufficient balance. Available: ₦${currentBalance.toLocaleString()}, attempted debit: ₦${amount.toLocaleString()}`,
      )
    }

    const newBalance = currentBalance - amount

    await tx
      .update(storeCreditWallets)
      .set({
        balance: String(newBalance),
        updatedAt: new Date(),
      })
      .where(eq(storeCreditWallets.id, wallet.id))

    const [txRecord] = await tx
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
  })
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
    if (product.isCustomAmount && data.customAmount) {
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

    return await db.transaction(async (tx) => {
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

      await tx.insert(payments).values({
        orderId: order.id,
        userId,
        provider: 'paystack',
        amount: amount.toFixed(2),
        currencyCode: 'NGN',
        status: 'pending',
      })

      const { scheduleEvent } = await import('./event-queue')
      await scheduleEvent('stale_order_check', new Date(Date.now() + 30 * 60 * 1000), {
        orderId: order.id,
        dedupeKey: order.id,
      }).catch(() => {})

      return {
        orderId: order.id,
        orderNumber: order.orderNumber,
        amount: amount.toFixed(2),
      }
    })
  })
