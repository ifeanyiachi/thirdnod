import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, gt, inArray, ne, sql, isNull } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { createGiftLink } from './gift-link.functions'
import { parseUnknownAddressPrice, UNKNOWN_ADDRESS_CURRENCY, UNKNOWN_ADDRESS_PRICE_KEY } from './unknown-address'
import { loadSenderGift } from './services/sender-gift'
import { ORDER_HOLD_MS, ORDER_REUSE_MS } from './order-hold'
import { isStoreCreditLine } from './store-credit-value'
import { rateLimit } from './rate-limit'
import { db } from './db'
import { assertOwnDraftNod } from './nod-ownership'
import {
  carts,
  cartItems,
  nods,
  nodRecipients,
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
  giftLinks,
  inventoryStockHistory,
  storeCreditWallets,
} from './db/schema'
import { storeCreditTransactions } from './db/schema'
import { deliveryPlaces, pickShippingZone } from './shipping-zones'
import { getPlatformSettingValue } from './services/platform-settings'
import { PHYSICAL_COPY_CURRENCY, PHYSICAL_COPY_LABELS, PHYSICAL_COPY_PRICES_KEY, copyNote, copyTypeFromNote, parseCopyPrices } from './physical-copy'
import {
  configuredPaymentProviderId,
  initializePaymentCheckout,
} from './payment-provider'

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
  state: z.string(),
})

/** The active zones for a country. */
function findCountryZones(countryCode: string) {
  return db
    .select({ id: shippingZones.id, states: shippingZones.states, area: shippingZones.area })
    .from(shippingZones)
    .innerJoin(shippingZoneCountries, eq(shippingZoneCountries.zoneId, shippingZones.id))
    .where(and(eq(shippingZones.isActive, true), eq(shippingZoneCountries.countryCode, countryCode)))
    .orderBy(shippingZones.createdAt, shippingZones.id)
}

/** Delivery prices for a state: one place with no area, or one per area. Empty: no delivery. */
export const calculateShipping = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => calculateShippingSchema.parse(data))
  .handler(async ({ data }) => {
    const places = deliveryPlaces(await findCountryZones(data.countryCode), data.state)
    if (places.length === 0) return { places: [] }

    const rates = await db
      .select({
        id: shippingRates.id,
        zoneId: shippingRates.zoneId,
        name: shippingRates.name,
        price: shippingRates.price,
        currencyCode: shippingRates.currencyCode,
        estimatedDaysMin: shippingRates.estimatedDaysMin,
        estimatedDaysMax: shippingRates.estimatedDaysMax,
      })
      .from(shippingRates)
      .where(and(inArray(shippingRates.zoneId, places.map((p) => p.zone.id)), eq(shippingRates.isActive, true)))
      .orderBy(shippingRates.price)

    return {
      places: places
        .map(({ area, zone }) => ({ area, rates: rates.filter((r) => r.zoneId === zone.id) }))
        .filter((place) => place.rates.length > 0),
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

  if (subtotal <= 0) {
    return { valid: false as const, message: "Discount codes can't be used on store credit" }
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

/** What a discount code applies to: everything in the cart except store credit. */
async function getDiscountableSubtotal(userId: string, nodId?: string): Promise<number> {
  const cart = await findActiveCart(userId, nodId)
  if (!cart) return 0

  const rows = await db
    .select({
      basePrice: products.basePrice,
      salePrice: products.salePrice,
      variantPriceAdj: productVariants.priceAdjustment,
      quantity: cartItems.quantity,
      itemType: cartItems.itemType,
      productType: products.productType,
    })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .leftJoin(productVariants, eq(cartItems.variantId, productVariants.id))
    .where(eq(cartItems.cartId, cart.id))

  return rows.filter((r) => !isStoreCreditLine(r)).reduce((sum, r) => {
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

    const subtotal = await getDiscountableSubtotal(session.user.id, data.nodId)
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
      /** Where a state is priced by area. */
      area: z.string().max(120).optional(),
    })
    .nullable()
    .optional(),
  discountCode: z.string().nullable().optional(),
  useStoreCredit: z.boolean().optional(),
  /** Nod gifts only: the recipient adds the address when they claim it. */
  addressUnknown: z.boolean().optional(),
})

/** The printed or handwritten copy asked for on a draft nod, at today's price. */
async function resolvePhysicalCopy(userId: string, nodId: string) {
  const [recipient] = await db
    .select({ sendPhysicalCopy: nodRecipients.sendPhysicalCopy, physicalType: nodRecipients.physicalType })
    .from(nodRecipients)
    .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
    .where(and(eq(nods.id, nodId), eq(nods.senderId, userId), eq(nods.status, 'draft'), isNull(nods.deletedAt)))
    .limit(1)
  if (!recipient?.sendPhysicalCopy || !recipient.physicalType) return null

  const price = parseCopyPrices(await getPlatformSettingValue(PHYSICAL_COPY_PRICES_KEY))[recipient.physicalType]
  if (price === null) {
    throw new Error(`${PHYSICAL_COPY_LABELS[recipient.physicalType]} copies aren't available right now`)
  }
  return { type: recipient.physicalType, price }
}

type OrderAddress = { address: string; state: string; country: string; area?: string }

/** A rate that delivers to this address, so nothing is posted unpaid or underpaid. */
async function findDeliveryRate(
  rateId: string | null | undefined,
  address: OrderAddress | null | undefined,
) {
  if (!rateId || !address?.address.trim()) return null
  const zone = pickShippingZone(await findCountryZones(address.country), address.state, address.area)
  if (!zone) return null
  const [rate] = await db
    .select({ price: shippingRates.price })
    .from(shippingRates)
    .where(and(eq(shippingRates.id, rateId), eq(shippingRates.zoneId, zone.id), eq(shippingRates.isActive, true)))
    .limit(1)
  return rate ?? null
}

/** One price wherever it goes, set in the admin panel. Null while there is none. */
async function getUnknownAddressRate() {
  const price = parseUnknownAddressPrice(await getPlatformSettingValue(UNKNOWN_ADDRESS_PRICE_KEY))
  return price === null ? null : { price: price.toFixed(2) }
}

/** Whether a cart holds anything to post. Store credit is delivered online. */
async function cartNeedsDelivery(cartId: string) {
  const [item] = await db
    .select({ id: cartItems.id })
    .from(cartItems)
    .innerJoin(products, eq(cartItems.productId, products.id))
    .where(and(eq(cartItems.cartId, cartId), ne(cartItems.itemType, 'store_credit'), ne(products.productType, 'store_credit')))
    .limit(1)
  return !!item
}

type OrderLine = { productId: string | null; variantId: string | null; quantity: number; unitPrice: string }

/** The nod's latest order still awaiting payment, if it is for exactly the same things. */
async function findSameUnpaidOrder(
  tx: Pick<typeof db, 'select'>,
  userId: string,
  nodId: string,
  want: {
    total: string
    shippingCost: string
    address: OrderAddress | null
    note: string | null
    lines: OrderLine[]
  },
) {
  const [order] = await tx
    .select({
      id: orders.id,
      orderNumber: orders.orderNumber,
      total: orders.total,
      shippingCost: orders.shippingCost,
      storeCreditApplied: orders.storeCreditApplied,
      shippingAddress: orders.shippingAddress,
      notesInternal: orders.notesInternal,
      paymentId: payments.id,
    })
    .from(orders)
    .innerJoin(payments, and(eq(payments.orderId, orders.id), eq(payments.status, 'pending')))
    .where(and(eq(orders.nodId, nodId), eq(orders.userId, userId), eq(orders.status, 'pending'), eq(orders.paymentStatus, 'pending'), gt(orders.createdAt, new Date(Date.now() - ORDER_REUSE_MS))))
    .orderBy(sql`${orders.createdAt} desc`)
    .limit(1)
  if (!order) return null

  const address = order.shippingAddress as typeof want.address
  const sameAddress =
    address?.address === want.address?.address &&
    address?.state === want.address?.state &&
    address?.area === want.address?.area &&
    address?.country === want.address?.country
  if (
    !sameAddress ||
    Number(order.total) !== Number(want.total) ||
    Number(order.shippingCost) !== Number(want.shippingCost) ||
    Number(order.storeCreditApplied) > 0 ||
    order.notesInternal !== want.note
  ) return null

  const lines = await tx
    .select({
      productId: orderItems.productId,
      variantId: orderItems.variantId,
      quantity: orderItems.quantity,
      unitPrice: orderItems.unitPrice,
    })
    .from(orderItems)
    .where(and(eq(orderItems.orderId, order.id), ne(orderItems.itemType, 'physical_nod')))
  const key = (list: OrderLine[]) =>
    list.map((l) => [l.productId, l.variantId, l.quantity, Number(l.unitPrice)].join(':')).sort().join('|')
  return key(lines) === key(want.lines) ? order : null
}

async function processOrder(
  userId: string,
  userEmail: string,
  data: {
    nodId?: string
    shippingRateId?: string | null
    shippingAddress?: OrderAddress | null
    discountCode?: string | null
    useStoreCredit?: boolean
    addressUnknown?: boolean
  },
) {
  if (data.nodId) await assertOwnDraftNod(userId, data.nodId)
  const cart = await findActiveCart(userId, data.nodId)
  const physicalCopy = data.nodId ? await resolvePhysicalCopy(userId, data.nodId) : null
  // A copy can be ordered on its own; its nod then has no gift cart.
  if (!cart && !physicalCopy) throw new Error('No active cart found')
  const needsDelivery = !!physicalCopy || (!!cart && (await cartNeedsDelivery(cart.id)))
  const awaitingAddress = needsDelivery && !!data.addressUnknown
  if (awaitingAddress && (!data.nodId || physicalCopy)) throw new Error('This order needs a delivery address')
  const shippingAddress = awaitingAddress ? null : (data.shippingAddress ?? null)
  const deliveryRate = awaitingAddress
    ? await getUnknownAddressRate()
    : needsDelivery
      ? await findDeliveryRate(data.shippingRateId, shippingAddress)
      : null
  if (awaitingAddress && !deliveryRate) throw new Error('Add the delivery address to send this gift')
  if (needsDelivery && !deliveryRate) throw new Error('Choose a delivery option for this address')

  const orderNumber = generateOrderNumber()

  const result = await db.transaction(async (tx) => {
    const rows = !cart ? [] : await tx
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

    if (rows.length === 0 && !physicalCopy) throw new Error('Cart is empty')

    const currencyCode = rows[0]?.currencyCode ?? PHYSICAL_COPY_CURRENCY
    if (physicalCopy && currencyCode !== PHYSICAL_COPY_CURRENCY) {
      throw new Error(`A physical copy can't be ordered with gifts priced in ${currencyCode}`)
    }
    if (awaitingAddress && currencyCode !== UNKNOWN_ADDRESS_CURRENCY) {
      throw new Error('Add the delivery address to send this gift')
    }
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
    const giftSubtotal = rowsWithPrice.reduce(
      (sum, r) => sum + Number(r.unitPrice) * r.quantity,
      0,
    )
    const subtotal = giftSubtotal + (physicalCopy?.price ?? 0)
    // Store credit is money: discounting it, or buying it with itself, would make more of it.
    const storeCreditSubtotal = rowsWithPrice
      .filter(isStoreCreditLine)
      .reduce((sum, r) => sum + Number(r.unitPrice) * r.quantity, 0)
    const discountable = giftSubtotal - storeCreditSubtotal

    const shippingCost = Number(deliveryRate?.price ?? 0)

    let discountAmount = 0
    let discountCodeId: string | null = null
    // Codes apply to gifts, not to the copy (as in validateDiscountCode).
    if (data.discountCode && discountable > 0) {
      const result = await checkDiscountCode(userId, data.discountCode, discountable, tx)
      if (result.valid) {
        discountAmount = Number(result.discountAmount)
        discountCodeId = result.discountId
      }
    }

    const total = Math.max(0, subtotal + shippingCost - discountAmount)

    const hasStoreCreditItems = rowsWithPrice.some(isStoreCreditLine)

    // Back from a payment that wasn't finished, with nothing changed: pay the same order,
    // which already holds the stock, instead of taking it twice.
    if (data.nodId && !data.useStoreCredit && !discountCodeId) {
      const unpaid = await findSameUnpaidOrder(tx, userId, data.nodId, {
        total: total.toFixed(2),
        shippingCost: shippingCost.toFixed(2),
        address: shippingAddress,
        note: physicalCopy ? copyNote(physicalCopy.type) : null,
        lines: rowsWithPrice,
      })
      if (unpaid) {
        if (cart) {
          await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id))
          await tx.delete(carts).where(eq(carts.id, cart.id))
        }
        return {
          orderId: unpaid.id,
          orderNumber: unpaid.orderNumber,
          hasStoreCreditItems,
          fullyCoveredByCredit: false,
          paymentAmount: total.toFixed(2),
          paymentId: unpaid.paymentId as string | null,
          currencyCode,
          reused: true,
        }
      }
    }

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
    const walletPayable = total - storeCreditSubtotal
    if (data.useStoreCredit && walletPayable > 0) {
      const [wallet] = await tx
        .select({ id: storeCreditWallets.id, balance: storeCreditWallets.balance })
        .from(storeCreditWallets)
        .where(eq(storeCreditWallets.userId, userId))
        .for('update')
        .limit(1)

      if (wallet && Number(wallet.balance) > 0) {
        storeCreditApplied = Math.min(Number(wallet.balance), walletPayable)
        lockedWallet = wallet
      }
    }

    const paymentAmount = total - storeCreditApplied
    const fullyCoveredByCredit = paymentAmount <= 0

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
        shippingAddress,
        awaitingAddress,
        notesInternal: physicalCopy ? copyNote(physicalCopy.type) : null,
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

    if (itemValues.length > 0) await tx.insert(orderItems).values(itemValues)
    if (physicalCopy) {
      await tx.insert(orderItems).values({
        orderId: order.id,
        itemType: 'physical_nod',
        quantity: 1,
        unitPrice: physicalCopy.price.toFixed(2),
        totalPrice: physicalCopy.price.toFixed(2),
      })
    }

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

    let externalPaymentId: string | null = null
    if (paymentAmount > 0) {
      const [externalPayment] = await tx.insert(payments).values({
        orderId: order.id,
        userId,
        provider: configuredPaymentProviderId(),
        amount: paymentAmount.toFixed(2),
        currencyCode,
        status: 'pending',
      }).returning({ id: payments.id })
      externalPaymentId = externalPayment?.id ?? null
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

    if (cart) {
      await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id))
      await tx.delete(carts).where(eq(carts.id, cart.id))
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      hasStoreCreditItems,
      fullyCoveredByCredit,
      paymentAmount: paymentAmount.toFixed(2),
      paymentId: externalPaymentId,
      currencyCode,
      reused: false,
    }
  })

  if (!result.fullyCoveredByCredit && !result.reused) {
    const { scheduleEvent } = await import('./event-queue')
    await scheduleEvent('stale_order_check', new Date(Date.now() + ORDER_HOLD_MS), {
      orderId: result.orderId,
      dedupeKey: result.orderId,
    }, 3, result.orderId)
  }

  if (result.fullyCoveredByCredit && (result.hasStoreCreditItems || awaitingAddress)) {
    await createGiftLink({ orderId: result.orderId, createdByUserId: userId })
  }

  let checkoutUrl: string | null = null

  if (!result.fullyCoveredByCredit) {
    if (!result.paymentId) throw new Error('Payment record was not created')
    const { env } = await import('./env')
    const checkout = await initializePaymentCheckout({
      paymentId: result.paymentId,
      orderId: result.orderId,
      amount: result.paymentAmount,
      currency: result.currencyCode,
      customerEmail: userEmail,
      returnUrl: data.nodId
        ? `${env.APP_URL}/nods/sent/${result.orderId}`
        : `${env.APP_URL}/shop/order/${result.orderId}`,
      cancelUrl: data.nodId
        ? `${env.APP_URL}/nods/new?draftId=${data.nodId}&payment=cancelled`
        : `${env.APP_URL}/shop/cart`,
      metadata: {
        purpose: data.nodId ? 'nod_order' : 'shop_order',
        orderNumber: result.orderNumber,
      },
    })
    checkoutUrl = checkout.checkoutUrl
  }

  return { ...result, checkoutUrl }
}

export const createOrder = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createOrderSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    return processOrder(session.user.id, session.user.email, data)
  })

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
        awaitingAddress: orders.awaitingAddress,
        notesInternal: orders.notesInternal,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.userId, session.user.id)))
      .limit(1)

    if (!row) throw new Error('Order not found')

    // Staff notes stay out of the response; only the kind of copy is read from them.
    const { notesInternal, ...publicRow } = row
    const copyType = copyTypeFromNote(notesInternal)
    // A wishlist gift goes to its owner's saved address, and a claimed gift to its claimer's.
    // Neither is the buyer's to see.
    const [[wishlistPayment], [claimedLink]] = await Promise.all([
      db
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.orderId, orderId), sql`${payments.providerResponse}->'metadata'->>'wishlistItemId' is not null`))
        .limit(1),
      db
        .select({ id: giftLinks.id })
        .from(giftLinks)
        .where(and(eq(giftLinks.orderId, orderId), ne(giftLinks.claimedByUserId, session.user.id)))
        .limit(1),
    ])
    const shipsToSomeoneElse = !!wishlistPayment || !!claimedLink
    const order = {
      ...publicRow,
      shipsToSomeoneElse,
      shippingAddress: shipsToSomeoneElse ? null : (row.shippingAddress as OrderAddress | null),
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

    const namedItems = items.map((item) =>
      item.itemType === 'physical_nod'
        ? { ...item, productName: `${copyType ? PHYSICAL_COPY_LABELS[copyType] : 'Physical'} copy of your nod` }
        : item,
    )
    return { order, items: namedItems, payment: paymentRows[0] ?? null, gift: await loadSenderGift(orderId, session.user.id) }
  })
