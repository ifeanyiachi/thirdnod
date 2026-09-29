import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, sql, isNull } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { createGiftLink, hashClaimPassword } from './gift-link.functions'
import { creditWallet } from './store-credit.functions'
import { rateLimit } from './rate-limit'
import { db } from './db'
import {
  carts,
  cartItems,
  orders,
  orderItems,
  payments,
  products,
  productVariants,
  productImages,
  vendors,
  shippingZones,
  shippingZoneCountries,
  shippingRates,
  discountCodes,
  discountUsage,
  inventoryStockHistory,
  storeCreditWallets,
} from './db/schema'
import { storeCreditTransactions } from './db/schema'

function generateOrderNumber() {
  const now = new Date()
  const y = now.getFullYear().toString().slice(-2)
  const m = (now.getMonth() + 1).toString().padStart(2, '0')
  const d = now.getDate().toString().padStart(2, '0')
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  const rand = Array.from(bytes).map(b => b.toString(36)).join('').slice(0, 8).toUpperCase()
  return `TN-${y}${m}${d}-${rand}`
}

async function findActiveCart(userId: string, nodId?: string) {
  const [cart] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(
      and(
        eq(carts.userId, userId),
        nodId ? eq(carts.nodId, nodId) : isNull(carts.nodId),
      ),
    )
    .orderBy(sql`${carts.createdAt} desc`)
    .limit(1)
  return cart ?? null
}

const calculateShippingSchema = z.object({
  countryCode: z.string(),
})

export const calculateShipping = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => calculateShippingSchema.parse(data))
  .handler(async ({ data }) => {
    const zone = await db
      .select({
        zoneId: shippingZoneCountries.zoneId,
        zoneName: shippingZones.name,
      })
      .from(shippingZoneCountries)
      .innerJoin(
        shippingZones,
        and(
          eq(shippingZones.id, shippingZoneCountries.zoneId),
          eq(shippingZones.isActive, true),
        ),
      )
      .where(eq(shippingZoneCountries.countryCode, data.countryCode))
      .limit(1)

    if (zone.length === 0) {
      return { available: false as const, message: 'Shipping not available to this country' }
    }

    const rates = await db
      .select({
        id: shippingRates.id,
        name: shippingRates.name,
        price: shippingRates.price,
        currencyCode: shippingRates.currencyCode,
        estimatedDaysMin: shippingRates.estimatedDaysMin,
        estimatedDaysMax: shippingRates.estimatedDaysMax,
      })
      .from(shippingRates)
      .where(
        and(
          eq(shippingRates.zoneId, zone[0]!.zoneId),
          eq(shippingRates.isActive, true),
        ),
      )
      .orderBy(shippingRates.price)

    if (rates.length === 0) {
      return { available: false as const, message: 'No shipping rates configured for this region' }
    }

    return {
      available: true as const,
      zoneName: zone[0]!.zoneName,
      rates,
    }
  })

const GENERIC_DISCOUNT_ERROR = 'Invalid or expired discount code'

const validateDiscountCodeSchema = z.object({
  code: z.string(),
  nodId: z.uuid().optional(),
})

async function checkDiscountCode(userId: string, code: string, subtotal: number, txDb: Pick<typeof db, 'select'> = db) {
  const [discount] = await txDb
    .select()
    .from(discountCodes)
    .where(
      and(
        eq(discountCodes.code, code.toUpperCase().trim()),
        eq(discountCodes.isActive, true),
      ),
    )
    .for('update')
    .limit(1)

  if (!discount) {
    return { valid: false as const, message: GENERIC_DISCOUNT_ERROR }
  }

  const now = new Date()
  if (discount.startsAt && now < discount.startsAt) {
    return { valid: false as const, message: GENERIC_DISCOUNT_ERROR }
  }
  if (discount.expiresAt && now > discount.expiresAt) {
    return { valid: false as const, message: GENERIC_DISCOUNT_ERROR }
  }

  if (
    discount.usageLimitTotal &&
    (discount.usageCount ?? 0) >= discount.usageLimitTotal
  ) {
    return { valid: false as const, message: GENERIC_DISCOUNT_ERROR }
  }

  if (discount.usageLimitPerUser) {
    const [usage] = await txDb
      .select({ count: sql<number>`count(*)` })
      .from(discountUsage)
      .where(
        and(
          eq(discountUsage.discountCodeId, discount.id),
          eq(discountUsage.userId, userId),
        ),
      )
    if ((usage?.count ?? 0) >= discount.usageLimitPerUser) {
      return { valid: false as const, message: GENERIC_DISCOUNT_ERROR }
    }
  }

  if (discount.minOrderAmount && subtotal < Number(discount.minOrderAmount)) {
    return {
      valid: false as const,
      message: `Minimum order amount is ${discount.minOrderAmount}`,
    }
  }

  let discountAmount: number
  if (discount.discountType === 'percentage') {
    discountAmount = subtotal * (Number(discount.discountValue) / 100)
    if (discount.maxDiscountAmount) {
      discountAmount = Math.min(discountAmount, Number(discount.maxDiscountAmount))
    }
  } else {
    discountAmount = Number(discount.discountValue)
  }

  discountAmount = Math.min(discountAmount, subtotal)

  return {
    valid: true as const,
    discountId: discount.id,
    discountType: discount.discountType,
    discountValue: discount.discountValue,
    discountAmount: discountAmount.toFixed(2),
    description: discount.description,
  }
}

async function getCartSubtotal(userId: string, nodId?: string): Promise<number> {
  const cart = await findActiveCart(userId, nodId)
  if (!cart) return 0

  const rows = await db
    .select({
      basePrice: products.basePrice,
      salePrice: products.salePrice,
      variantPriceAdj: productVariants.priceAdjustment,
      quantity: cartItems.quantity,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .where(eq(cartItems.cartId, cart.id))

  return rows.reduce((sum, r) => {
    const base = Number(r.salePrice && Number(r.salePrice) < Number(r.basePrice) ? r.salePrice : r.basePrice)
    const adj = Number(r.variantPriceAdj ?? 0)
    return sum + (base + adj) * r.quantity
  }, 0)
}

export const validateDiscountCode = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => validateDiscountCodeSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    const { ok } = await rateLimit({
      name: 'discount-validate',
      key: session.user.id,
      limit: 10,
      windowMs: 5 * 60 * 1000,
    })
    if (!ok) {
      return { valid: false as const, message: 'Too many attempts. Please try again later.' }
    }

    const subtotal = await getCartSubtotal(session.user.id, data.nodId)
    return checkDiscountCode(session.user.id, data.code, subtotal)
  })

const createOrderSchema = z.object({
  nodId: z.uuid().optional(),
  shippingRateId: z.uuid().nullable().optional(),
  shippingAddress: z
    .object({
      address: z.string(),
      state: z.string(),
      country: z.string(),
    })
    .nullable()
    .optional(),
  discountCode: z.string().nullable().optional(),
  claimPassword: z.string().nullable().optional(),
  useStoreCredit: z.boolean().optional(),
})

async function processOrder(
  userId: string,
  userEmail: string,
  data: {
    nodId?: string
    shippingRateId?: string | null
    shippingAddress?: { address: string; state: string; country: string } | null
    discountCode?: string | null
    claimPassword?: string | null
    useStoreCredit?: boolean
  },
) {
  const cart = await findActiveCart(userId, data.nodId)
  if (!cart) throw new Error('No active cart found')

  const orderNumber = generateOrderNumber()

  const result = await db.transaction(async (tx) => {
    const rows = await tx
      .select({
        cartItemId: cartItems.id,
        itemType: cartItems.itemType,
        productId: cartItems.productId,
        variantId: cartItems.variantId,
        giftCardProductId: cartItems.giftCardProductId,
        giftCardValue: cartItems.giftCardValue,
        storeCreditAmount: cartItems.storeCreditAmount,
        quantity: cartItems.quantity,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        productType: products.productType,
        variantPriceAdj: productVariants.priceAdjustment,
        currencyCode: sql<string>`coalesce(${vendors.currencyCode}, 'NGN')`,
      })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .leftJoin(
        vendors,
        eq(products.vendorId, vendors.id),
      )
      .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
      .where(eq(cartItems.cartId, cart.id))
      .for('update', { of: [cartItems, products] })

    if (rows.length === 0) throw new Error('Cart is empty')

    const currencyCode = rows[0]!.currencyCode
    const rowsWithPrice = rows.map((r) => {
      if (r.itemType === 'store_credit' || r.productType === 'store_credit') {
        const price = r.storeCreditAmount ?? r.basePrice
        return { ...r, unitPrice: Number(price).toFixed(2) }
      }
      const base = Number(r.salePrice && Number(r.salePrice) < Number(r.basePrice)
        ? r.salePrice
        : r.basePrice)
      const adj = Number(r.variantPriceAdj ?? 0)
      return { ...r, unitPrice: (base + adj).toFixed(2) }
    })
    const subtotal = rowsWithPrice.reduce(
      (sum, r) => sum + Number(r.unitPrice) * r.quantity,
      0,
    )

    let shippingCost = 0
    if (data.shippingRateId) {
      const [rate] = await tx
        .select({ price: shippingRates.price })
        .from(shippingRates)
        .where(eq(shippingRates.id, data.shippingRateId))
        .limit(1)
      if (rate) shippingCost = Number(rate.price)
    }

    let discountAmount = 0
    let discountCodeId: string | null = null
    if (data.discountCode) {
      const result = await checkDiscountCode(userId, data.discountCode, subtotal, tx)
      if (result.valid) {
        discountAmount = Number(result.discountAmount)
        discountCodeId = result.discountId
      }
    }

    const total = Math.max(0, subtotal + shippingCost - discountAmount)

    const hasStoreCreditItems = rowsWithPrice.some(
      (r) => r.itemType === 'store_credit' || r.productType === 'store_credit',
    )

    for (const r of rowsWithPrice) {
      if (!r.productId) continue
      if (r.itemType === 'store_credit' || r.productType === 'store_credit') continue

      const [locked] = await tx
        .select({ stockQuantity: products.stockQuantity, name: products.name })
        .from(products)
        .where(eq(products.id, r.productId))
        .for('update')
        .limit(1)

      if (!locked) throw new Error(`Product not found`)
      if ((locked.stockQuantity ?? 0) < r.quantity) {
        throw new Error(`Insufficient stock for "${locked.name}" (available: ${locked.stockQuantity ?? 0})`)
      }

      const newStock = (locked.stockQuantity ?? 0) - r.quantity
      await tx
        .update(products)
        .set({ stockQuantity: newStock, updatedAt: new Date() })
        .where(eq(products.id, r.productId))

      await tx.insert(inventoryStockHistory).values({
        productId: r.productId,
        variantId: r.variantId,
        quantityChange: -r.quantity,
        quantityAfter: newStock,
        reason: 'sale',
        referenceId: orderNumber,
      })

      if (r.variantId) {
        const [lockedVariant] = await tx
          .select({ stockQuantity: productVariants.stockQuantity, name: productVariants.name })
          .from(productVariants)
          .where(eq(productVariants.id, r.variantId))
          .for('update')
          .limit(1)

        if (lockedVariant && (lockedVariant.stockQuantity ?? 0) < r.quantity) {
          throw new Error(`Insufficient stock for variant "${lockedVariant.name ?? 'unknown'}" of "${locked.name}" (available: ${lockedVariant.stockQuantity ?? 0})`)
        }

        await tx
          .update(productVariants)
          .set({
            stockQuantity: sql`${productVariants.stockQuantity} - ${r.quantity}`,
            updatedAt: new Date(),
          })
          .where(eq(productVariants.id, r.variantId))
      }
    }

    let storeCreditApplied = 0
    let lockedWallet: { id: string; balance: string } | null = null
    if (data.useStoreCredit && total > 0) {
      const [wallet] = await tx
        .select({ id: storeCreditWallets.id, balance: storeCreditWallets.balance })
        .from(storeCreditWallets)
        .where(eq(storeCreditWallets.userId, userId))
        .for('update')
        .limit(1)

      if (wallet && Number(wallet.balance) > 0) {
        storeCreditApplied = Math.min(Number(wallet.balance), total)
        lockedWallet = wallet
      }
    }

    const paystackAmount = total - storeCreditApplied
    const fullyCoveredByCredit = storeCreditApplied > 0 && paystackAmount <= 0

    const [order] = await tx
      .insert(orders)
      .values({
        userId,
        nodId: data.nodId ?? null,
        orderNumber,
        subtotal: subtotal.toFixed(2),
        shippingCost: shippingCost.toFixed(2),
        discountAmount: discountAmount.toFixed(2),
        total: total.toFixed(2),
        storeCreditApplied: storeCreditApplied.toFixed(2),
        currencyCode,
        discountCodeId,
        shippingAddress: data.shippingAddress ?? null,
        status: fullyCoveredByCredit ? 'confirmed' : 'pending',
        paymentStatus: fullyCoveredByCredit ? 'completed' : 'pending',
      })
      .returning({ id: orders.id, orderNumber: orders.orderNumber })

    if (!order) throw new Error('Failed to create order')

    const itemValues = rowsWithPrice.map((r) => ({
      orderId: order.id,
      itemType: r.itemType,
      productId: r.productId,
      variantId: r.variantId,
      giftCardProductId: r.giftCardProductId,
      giftCardValue: r.giftCardValue,
      storeCreditAmount: r.storeCreditAmount,
      quantity: r.quantity,
      unitPrice: r.unitPrice,
      totalPrice: (Number(r.unitPrice) * r.quantity).toFixed(2),
      fulfillmentStatus: 'pending' as const,
    }))

    await tx.insert(orderItems).values(itemValues)

    if (storeCreditApplied > 0) {
      await tx.insert(payments).values({
        orderId: order.id,
        userId,
        provider: 'store_credit',
        amount: storeCreditApplied.toFixed(2),
        currencyCode,
        status: 'completed',
        paidAt: new Date(),
      })
    }

    if (paystackAmount > 0) {
      await tx.insert(payments).values({
        orderId: order.id,
        userId,
        provider: 'paystack',
        amount: paystackAmount.toFixed(2),
        currencyCode,
        status: 'pending',
      })
    }

    if (storeCreditApplied > 0 && lockedWallet) {
      const newBalance = Number(lockedWallet.balance) - storeCreditApplied

      await tx
        .update(storeCreditWallets)
        .set({ balance: String(newBalance), updatedAt: new Date() })
        .where(eq(storeCreditWallets.id, lockedWallet.id))

      await tx.insert(storeCreditTransactions).values({
        walletId: lockedWallet.id,
        type: 'checkout_spend',
        amount: String(-storeCreditApplied),
        balanceAfter: String(newBalance),
        referenceType: 'order',
        referenceId: order.id,
        description: `Payment for order #${orderNumber}`,
      })
    }

    if (discountCodeId) {
      await tx.insert(discountUsage).values({
        discountCodeId,
        userId,
        orderId: order.id,
      })
      await tx
        .update(discountCodes)
        .set({ usageCount: sql`${discountCodes.usageCount} + 1` })
        .where(eq(discountCodes.id, discountCodeId))
    }

    await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id))
    await tx.delete(carts).where(eq(carts.id, cart.id))

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      hasStoreCreditItems,
      fullyCoveredByCredit,
      paystackAmount: paystackAmount.toFixed(2),
      currencyCode,
    }
  })

  if (!result.fullyCoveredByCredit) {
    const { scheduleEvent } = await import('./event-queue')
    await scheduleEvent('stale_order_check', new Date(Date.now() + 30 * 60 * 1000), {
      orderId: result.orderId,
      dedupeKey: result.orderId,
    }, 3, result.orderId)
  }

  if (result.fullyCoveredByCredit && result.hasStoreCreditItems) {
    const claimPasswordHash = data.claimPassword && data.claimPassword.length > 0
      ? await hashClaimPassword(data.claimPassword)
      : undefined
    await createGiftLink({
      orderId: result.orderId,
      createdByUserId: userId,
      claimPasswordHash,
    })
  }

  let paystackUrl: string | null = null

  if (!result.fullyCoveredByCredit) {
    const { env } = await import('./env')
    const secretKey = env.PAYSTACK_SECRET_KEY
    if (!secretKey) throw new Error('Payment not configured')

    const paystackAmount = Math.round(Number(result.paystackAmount) * 100)
    const response = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: userEmail,
        amount: paystackAmount,
        currency: result.currencyCode,
        callback_url: `${env.APP_URL}/shop/order/${result.orderId}`,
        metadata: {
          orderId: result.orderId,
          orderNumber: result.orderNumber,
          claimPasswordHash: data.claimPassword && data.claimPassword.length > 0
            ? await hashClaimPassword(data.claimPassword)
            : undefined,
        },
      }),
    })

    const paystackResult = await response.json() as { status: boolean; data?: { authorization_url: string; reference: string } }
    if (!paystackResult.status || !paystackResult.data) {
      throw new Error('Failed to initialize payment')
    }

    paystackUrl = paystackResult.data.authorization_url
  }

  return { ...result, paystackUrl }
}

export const createOrder = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createOrderSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    return processOrder(session.user.id, session.user.email, data)
  })

type ShippingAddress = {
  address: string
  state: string
  country: string
} | null

export const getOrder = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: orderId }) => {
    const session = await ensureSession()

    const [row] = await db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        subtotal: orders.subtotal,
        shippingCost: orders.shippingCost,
        discountAmount: orders.discountAmount,
        total: orders.total,
        currencyCode: orders.currencyCode,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        storeCreditApplied: orders.storeCreditApplied,
        shippingAddress: orders.shippingAddress,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, session.user.id)))
      .limit(1)

    if (!row) throw new Error('Order not found')

    const order = {
      ...row,
      shippingAddress: row.shippingAddress as ShippingAddress,
    }

    const [items, paymentRows] = await Promise.all([
      db
        .select({
          id: orderItems.id,
          itemType: orderItems.itemType,
          productName: products.name,
          productSlug: products.slug,
          variantName: productVariants.name,
          imageUrl: productImages.imageUrl,
          quantity: orderItems.quantity,
          unitPrice: orderItems.unitPrice,
          totalPrice: orderItems.totalPrice,
          fulfillmentStatus: orderItems.fulfillmentStatus,
        })
        .from(orderItems)
        .leftJoin(products, eq(orderItems.productId, products.id))
        .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .leftJoin(
          productImages,
          and(
            eq(productImages.productId, products.id),
            eq(productImages.isPrimary, true),
          ),
        )
        .where(eq(orderItems.orderId, orderId)),
      db
        .select({
          id: payments.id,
          provider: payments.provider,
          status: payments.status,
          amount: payments.amount,
          paidAt: payments.paidAt,
        })
        .from(payments)
        .where(eq(payments.orderId, orderId))
        .orderBy(sql`${payments.createdAt} desc`)
        .limit(1),
    ])

    return { order, items, payment: paymentRows[0] ?? null }
  })

export async function refundOrderStoreCredit(orderId: string) {
  const [order] = await db
    .select({
      id: orders.id,
      userId: orders.userId,
      orderNumber: orders.orderNumber,
      storeCreditApplied: orders.storeCreditApplied,
    })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1)

  if (!order) throw new Error('Order not found')

  const creditApplied = Number(order.storeCreditApplied ?? 0)
  if (creditApplied <= 0) return { refunded: false, amount: 0 }

  await creditWallet({
    userId: order.userId,
    amount: creditApplied,
    txType: 'refund',
    referenceType: 'order',
    referenceId: order.id,
    description: `Refund from order #${order.orderNumber}`,
  })

  return { refunded: true, amount: creditApplied }
}
