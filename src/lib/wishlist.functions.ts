import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, gt, max, sql } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import { ownMediaUrl } from './media-url'
import { CHECKOUT_MINUTES, ORDER_HOLD_MS } from './order-hold'
import { rateLimit } from './rate-limit'
import {
  wishlists,
  wishlistItems,
  userBankDetails,
  users,
  userProfileSettings,
  products,
  productImages,
  featureFlags,
  inventoryStockHistory,
  orders,
  orderItems,
  payments,
} from './db/schema'
import {
  configuredPaymentProviderId,
  initializePaymentCheckout,
} from './payment-provider'
import {
  decideStoreItemPurchase,
  nextDisplayOrder,
} from './wishlist-rules'

async function ensureWishlistFeatureEnabled() {
  const [flag] = await db
    .select({ enabled: featureFlags.enabled })
    .from(featureFlags)
    .where(eq(featureFlags.key, 'wishlist_enabled'))
    .limit(1)
  if (!flag?.enabled) {
    throw new Error('Wishlist feature is currently disabled')
  }
}

export const isWishlistFeatureEnabled = createServerFn({ method: 'GET' }).handler(
  async () => {
    const [flag] = await db
      .select({ enabled: featureFlags.enabled })
      .from(featureFlags)
      .where(eq(featureFlags.key, 'wishlist_enabled'))
      .limit(1)
    return flag?.enabled ?? false
  },
)

// ── Owner functions (require auth) ──────────────────────────────

export const getMyWishlist = createServerFn({ method: 'GET' }).handler(
  async () => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const [wishlist] = await db
      .select()
      .from(wishlists)
      .where(eq(wishlists.userId, session.user.id))
      .limit(1)

    if (!wishlist) return null

    const items = await db
      .select({
        id: wishlistItems.id,
        itemType: wishlistItems.itemType,
        name: wishlistItems.name,
        description: wishlistItems.description,
        imageUrl: wishlistItems.imageUrl,
        price: wishlistItems.price,
        currencyCode: wishlistItems.currencyCode,
        productId: wishlistItems.productId,
        isFulfilled: wishlistItems.isFulfilled,
        fulfilledAt: wishlistItems.fulfilledAt,
        displayOrder: wishlistItems.displayOrder,
        createdAt: wishlistItems.createdAt,
      })
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, wishlist.id))
      .orderBy(asc(wishlistItems.displayOrder))

    return { ...wishlist, items }
  },
)

export const createWishlist = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z.object({ title: z.string().max(255).optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const [existing] = await db
      .select({ id: wishlists.id })
      .from(wishlists)
      .where(eq(wishlists.userId, session.user.id))
      .limit(1)

    if (existing) throw new Error('You already have a wishlist')

    const [wishlist] = await db
      .insert(wishlists)
      .values({ userId: session.user.id, title: data.title, isActive: true })
      .returning()

    return wishlist
  })

const updateWishlistSchema = z.object({
  title: z.string().max(255).optional(),
  isActive: z.boolean().optional(),
})

export const updateWishlist = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateWishlistSchema.parse(data))
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const [wishlist] = await db
      .select({ id: wishlists.id })
      .from(wishlists)
      .where(eq(wishlists.userId, session.user.id))
      .limit(1)

    if (!wishlist) throw new Error('Wishlist not found')

    if (data.isActive) {
      const [user] = await db
        .select({ shippingAddress: users.shippingAddress })
        .from(users)
        .where(eq(users.id, session.user.id))
        .limit(1)

      if (!user?.shippingAddress) {
        throw new Error('Please add your shipping address before activating your wishlist')
      }
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.title !== undefined) updates.title = data.title
    if (data.isActive !== undefined) updates.isActive = data.isActive

    await db
      .update(wishlists)
      .set(updates)
      .where(eq(wishlists.id, wishlist.id))

    return { ok: true }
  })

const addCustomItemSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  imageUrl: ownMediaUrl.optional(),
  price: z.string().regex(/^\d+(\.\d{1,2})?$/),
  currencyCode: z.string().length(3).optional(),
})

export const addCustomWishlistItem = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addCustomItemSchema.parse(data))
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const [wishlist] = await db
      .select({ id: wishlists.id })
      .from(wishlists)
      .where(eq(wishlists.userId, session.user.id))
      .limit(1)

    if (!wishlist) throw new Error('Create a wishlist first')

    const [bankDetails] = await db
      .select({ id: userBankDetails.id })
      .from(userBankDetails)
      .where(eq(userBankDetails.userId, session.user.id))
      .limit(1)

    if (!bankDetails) {
      throw new Error('Please add your bank details before adding custom items')
    }

    await ensureShippingAddress(session.user.id)

    const [maxOrder] = await db
      .select({ max: max(wishlistItems.displayOrder) })
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, wishlist.id))

    const nextOrder = nextDisplayOrder(maxOrder?.max)

    const [item] = await db
      .insert(wishlistItems)
      .values({
        wishlistId: wishlist.id,
        itemType: 'custom',
        name: data.name,
        description: data.description,
        imageUrl: data.imageUrl,
        price: data.price,
        currencyCode: data.currencyCode ?? 'NGN',
        displayOrder: nextOrder,
      })
      .returning()

    return item
  })

const addStoreItemSchema = z.object({
  productId: z.uuid(),
})

export const addStoreWishlistItem = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addStoreItemSchema.parse(data))
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const [wishlist] = await db
      .select({ id: wishlists.id })
      .from(wishlists)
      .where(eq(wishlists.userId, session.user.id))
      .limit(1)

    if (!wishlist) throw new Error('Create a wishlist first')

    const [product] = await db
      .select({
        id: products.id,
        name: products.name,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        status: products.status,
      })
      .from(products)
      .where(and(eq(products.id, data.productId), eq(products.status, 'active')))
      .limit(1)

    if (!product) throw new Error('Product not found or unavailable')

    const [existingItem] = await db
      .select({ id: wishlistItems.id })
      .from(wishlistItems)
      .where(
        and(
          eq(wishlistItems.wishlistId, wishlist.id),
          eq(wishlistItems.productId, data.productId),
        ),
      )
      .limit(1)

    if (existingItem) throw new Error('This product is already in your wishlist')

    await ensureShippingAddress(session.user.id)

    const [primaryImage] = await db
      .select({ imageUrl: productImages.imageUrl })
      .from(productImages)
      .where(
        and(
          eq(productImages.productId, product.id),
          eq(productImages.isPrimary, true),
        ),
      )
      .limit(1)

    const [maxOrder] = await db
      .select({ max: max(wishlistItems.displayOrder) })
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, wishlist.id))

    const nextOrder = nextDisplayOrder(maxOrder?.max)

    const [item] = await db
      .insert(wishlistItems)
      .values({
        wishlistId: wishlist.id,
        itemType: 'store',
        name: product.name,
        imageUrl: primaryImage?.imageUrl,
        price: product.salePrice ?? product.basePrice,
        currencyCode: 'NGN',
        productId: product.id,
        displayOrder: nextOrder,
      })
      .returning()

    return item
  })

const removeItemSchema = z.object({
  itemId: z.uuid(),
})

export const removeWishlistItem = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => removeItemSchema.parse(data))
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const [wishlist] = await db
      .select({ id: wishlists.id })
      .from(wishlists)
      .where(eq(wishlists.userId, session.user.id))
      .limit(1)

    if (!wishlist) throw new Error('Wishlist not found')

    const [item] = await db
      .select({ id: wishlistItems.id, isFulfilled: wishlistItems.isFulfilled })
      .from(wishlistItems)
      .where(
        and(
          eq(wishlistItems.id, data.itemId),
          eq(wishlistItems.wishlistId, wishlist.id),
        ),
      )
      .limit(1)

    if (!item) throw new Error('Item not found')
    if (item.isFulfilled) throw new Error('Cannot remove a fulfilled item')

    await db.delete(wishlistItems).where(eq(wishlistItems.id, data.itemId))

    return { ok: true }
  })

const reorderSchema = z.object({
  itemIds: z.array(z.uuid()),
})

export const reorderWishlistItems = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => reorderSchema.parse(data))
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const [wishlist] = await db
      .select({ id: wishlists.id })
      .from(wishlists)
      .where(eq(wishlists.userId, session.user.id))
      .limit(1)

    if (!wishlist) throw new Error('Wishlist not found')

    await db.transaction(async (tx) => {
      for (let i = 0; i < data.itemIds.length; i++) {
        await tx
          .update(wishlistItems)
          .set({ displayOrder: i })
          .where(
            and(
              eq(wishlistItems.id, data.itemIds[i]),
              eq(wishlistItems.wishlistId, wishlist.id),
            ),
          )
      }
    })

    return { ok: true }
  })

const markFulfilledSchema = z.object({
  itemId: z.uuid(),
})

export const markWishlistItemFulfilled = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => markFulfilledSchema.parse(data))
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const [wishlist] = await db
      .select({ id: wishlists.id })
      .from(wishlists)
      .where(eq(wishlists.userId, session.user.id))
      .limit(1)

    if (!wishlist) throw new Error('Wishlist not found')

    const [item] = await db
      .select({
        id: wishlistItems.id,
        itemType: wishlistItems.itemType,
        isFulfilled: wishlistItems.isFulfilled,
      })
      .from(wishlistItems)
      .where(
        and(
          eq(wishlistItems.id, data.itemId),
          eq(wishlistItems.wishlistId, wishlist.id),
        ),
      )
      .limit(1)

    if (!item) throw new Error('Item not found')
    if (item.itemType !== 'custom') throw new Error('Only custom items can be manually fulfilled')
    if (item.isFulfilled) throw new Error('Item is already fulfilled')

    await db
      .update(wishlistItems)
      .set({ isFulfilled: true, fulfilledAt: new Date() })
      .where(eq(wishlistItems.id, data.itemId))

    return { ok: true }
  })

// ── Public functions ────────────────────────────────────────────

const getPublicWishlistSchema = z.object({
  username: z.string(),
})

export const getPublicWishlist = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getPublicWishlistSchema.parse(data))
  .handler(async ({ data }) => {
    const [flag] = await db
      .select({ enabled: featureFlags.enabled })
      .from(featureFlags)
      .where(eq(featureFlags.key, 'wishlist_enabled'))
      .limit(1)

    if (!flag?.enabled) return null

    const [user] = await db
      .select({ id: users.id, displayName: users.displayName, name: users.name })
      .from(users)
      .where(eq(users.username, data.username.toLowerCase()))
      .limit(1)

    if (!user) return null

    const [privacy] = await db
      .select({ wishlistEnabled: userProfileSettings.wishlistEnabled })
      .from(userProfileSettings)
      .where(eq(userProfileSettings.userId, user.id))
      .limit(1)

    if (!privacy?.wishlistEnabled) return null

    const [wishlist] = await db
      .select({ id: wishlists.id, title: wishlists.title, isActive: wishlists.isActive })
      .from(wishlists)
      .where(and(eq(wishlists.userId, user.id), eq(wishlists.isActive, true)))
      .limit(1)

    if (!wishlist) return null

    const items = await db
      .select({
        id: wishlistItems.id,
        itemType: wishlistItems.itemType,
        name: wishlistItems.name,
        description: wishlistItems.description,
        imageUrl: wishlistItems.imageUrl,
        price: wishlistItems.price,
        currencyCode: wishlistItems.currencyCode,
        productId: wishlistItems.productId,
        isFulfilled: wishlistItems.isFulfilled,
        displayOrder: wishlistItems.displayOrder,
      })
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, wishlist.id))
      .orderBy(asc(wishlistItems.displayOrder))

    return {
      title: wishlist.title,
      ownerName: user.displayName || user.name,
      items,
    }
  })

const getBankDetailsForItemSchema = z.object({
  itemId: z.uuid(),
})

export const getRecipientBankDetails = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => getBankDetailsForItemSchema.parse(data))
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()
    // Enough for giving gifts, too few to collect account numbers.
    const { ok } = await rateLimit({ name: 'wishlist-bank-details', key: session.user.id, limit: 20, windowMs: 24 * 60 * 60_000 })
    if (!ok) throw new Error('Too many bank details opened today. Please try again tomorrow.')

    const [item] = await db
      .select({
        itemType: wishlistItems.itemType,
        wishlistId: wishlistItems.wishlistId,
        isFulfilled: wishlistItems.isFulfilled,
      })
      .from(wishlistItems)
      .where(eq(wishlistItems.id, data.itemId))
      .limit(1)

    if (!item) throw new Error('Item not found')
    if (item.itemType !== 'custom') throw new Error('Bank details only available for custom items')
    if (item.isFulfilled) throw new Error('This item has already been fulfilled')

    const [wishlist] = await db
      .select({ userId: wishlists.userId })
      .from(wishlists)
      .where(eq(wishlists.id, item.wishlistId))
      .limit(1)

    if (!wishlist) throw new Error('Wishlist not found')
    if (!(await isWishlistPublic(db, item.wishlistId))) throw new Error('This wishlist is not available')

    const [bank] = await db
      .select({
        bankName: userBankDetails.bankName,
        accountNumber: userBankDetails.accountNumber,
        accountName: userBankDetails.accountName,
      })
      .from(userBankDetails)
      .where(eq(userBankDetails.userId, wishlist.userId))
      .limit(1)

    if (!bank) throw new Error('Recipient has not set up bank details')

    return bank
  })

// ── Purchase flow (store items) ────────────────────────────────

const initializePurchaseSchema = z.object({
  itemId: z.uuid(),
  callbackUrl: z.url(),
})

function generateOrderNumber() {
  const now = new Date()
  const y = now.getFullYear().toString().slice(-2)
  const m = (now.getMonth() + 1).toString().padStart(2, '0')
  const d = now.getDate().toString().padStart(2, '0')
  const bytes = crypto.getRandomValues(new Uint8Array(4))
  const rand = Array.from(bytes).map((b) => b.toString(36)).join('').slice(0, 8).toUpperCase()
  return `TN-${y}${m}${d}-${rand}`
}

export const initializeWishlistPurchase = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => initializePurchaseSchema.parse(data))
  .handler(async ({ data }) => {
    await ensureWishlistFeatureEnabled()
    const session = await ensureSession()

    const orderNumber = generateOrderNumber()
    const result = await db.transaction(async (tx) => {
      const [item] = await tx
        .select({
          id: wishlistItems.id,
          itemType: wishlistItems.itemType,
          name: wishlistItems.name,
          currencyCode: wishlistItems.currencyCode,
          isFulfilled: wishlistItems.isFulfilled,
          wishlistId: wishlistItems.wishlistId,
          productId: wishlistItems.productId,
        })
        .from(wishlistItems)
        .where(eq(wishlistItems.id, data.itemId))
        .for('update')
        .limit(1)

      if (!item) throw new Error('Item not found')

      const [wishlist] = await tx
        .select({ userId: wishlists.userId })
        .from(wishlists)
        .where(eq(wishlists.id, item.wishlistId))
        .limit(1)

      if (!wishlist) throw new Error('Wishlist not found')

      const [product] = item.productId
        ? await tx
            .select({
              status: products.status,
              productType: products.productType,
              basePrice: products.basePrice,
              salePrice: products.salePrice,
            })
            .from(products)
            .where(eq(products.id, item.productId))
            .limit(1)
        : []

      // Stored in providerResponse.metadata at insert (below) and by initializePaymentCheckout.
      const [pendingPayment] = await tx
        .select({ userId: payments.userId, orderId: payments.orderId, paymentId: payments.id })
        .from(payments)
        .where(
          and(
            eq(payments.status, 'pending'),
            gt(payments.createdAt, new Date(Date.now() - CHECKOUT_MINUTES * 60_000)),
            sql`${payments.providerResponse}->'metadata'->>'wishlistItemId' = ${item.id}`,
          ),
        )
        .limit(1)

      const decision = decideStoreItemPurchase({
        item,
        product: product ?? null,
        ownerId: wishlist.userId,
        buyerId: session.user.id,
        isVisible: await isWishlistPublic(tx, item.wishlistId),
        pendingPayment: pendingPayment ?? null,
      })

      if (decision.kind === 'error') throw new Error(decision.message)

      const currencyCode = (item.currencyCode ?? 'NGN').toUpperCase()

      if (decision.kind === 'resume') {
        const [existing] = await tx
          .select({ orderNumber: orders.orderNumber, amount: payments.amount })
          .from(payments)
          .innerJoin(orders, eq(orders.id, payments.orderId))
          .where(eq(payments.id, decision.paymentId))
          .limit(1)
        return {
          resumed: true,
          orderId: decision.orderId,
          orderNumber: existing?.orderNumber ?? '',
          paymentId: decision.paymentId,
          amount: existing?.amount ?? '0.00',
          currencyCode,
          wishlistItemId: item.id,
          itemName: item.name,
          productId: item.productId,
        }
      }

      const amount = decision.amount
      // Held like any other order's stock, and given back if this one is never paid.
      if (item.productId && product?.productType !== 'store_credit') {
        const [held] = await tx
          .update(products)
          .set({ stockQuantity: sql`${products.stockQuantity} - 1`, updatedAt: new Date() })
          .where(and(eq(products.id, item.productId), gt(products.stockQuantity, 0)))
          .returning({ stockQuantity: products.stockQuantity })
        if (!held) throw new Error('This gift is out of stock right now')
        await tx.insert(inventoryStockHistory).values({
          productId: item.productId,
          quantityChange: -1,
          quantityAfter: held.stockQuantity ?? 0,
          reason: 'sale',
          referenceId: orderNumber,
        })
      }
      // Keep the item's displayed price in step with the store.
      await tx.update(wishlistItems).set({ price: amount }).where(eq(wishlistItems.id, item.id))

      const [recipient] = await tx
        .select({ shippingAddress: users.shippingAddress })
        .from(users)
        .where(eq(users.id, wishlist.userId))
        .limit(1)

      const [order] = await tx
        .insert(orders)
        .values({
          userId: session.user.id,
          orderNumber,
          subtotal: amount,
          shippingCost: '0.00',
          discountAmount: '0.00',
          total: amount,
          currencyCode,
          shippingAddress: recipient?.shippingAddress ?? null,
          status: 'pending',
          paymentStatus: 'pending',
        })
        .returning({ id: orders.id, orderNumber: orders.orderNumber })

      if (!order) throw new Error('Failed to create wishlist order')

      await tx.insert(orderItems).values({
        orderId: order.id,
        itemType: 'shop_product',
        productId: item.productId,
        quantity: 1,
        unitPrice: amount,
        totalPrice: amount,
        fulfillmentStatus: 'pending',
      })

      const [payment] = await tx
        .insert(payments)
        .values({
          orderId: order.id,
          userId: session.user.id,
          provider: configuredPaymentProviderId(),
          amount,
          currencyCode,
          status: 'pending',
          // Seen by the pending-checkout check above before the provider checkout exists.
          providerResponse: { metadata: { wishlistItemId: item.id } },
        })
        .returning({ id: payments.id })

      return {
        resumed: false,
        orderId: order.id,
        orderNumber: order.orderNumber,
        paymentId: payment?.id ?? null,
        amount,
        currencyCode,
        wishlistItemId: item.id,
        itemName: item.name,
        productId: item.productId,
      }
    })

    if (!result.paymentId) throw new Error('Payment record was not created')
    if (!result.resumed) {
      const { scheduleEvent } = await import('./event-queue')
      await scheduleEvent('stale_order_check', new Date(Date.now() + ORDER_HOLD_MS), {
        orderId: result.orderId,
        dedupeKey: result.orderId,
      }, 3, result.orderId).catch(() => {})
    }

    const checkout = await initializePaymentCheckout({
      paymentId: result.paymentId,
      orderId: result.orderId,
      amount: result.amount,
      currency: result.currencyCode,
      customerEmail: session.user.email,
      returnUrl: data.callbackUrl,
      cancelUrl: data.callbackUrl,
      metadata: {
        purpose: 'wishlist_purchase',
        wishlistItemId: result.wishlistItemId,
        fulfilledByUserId: session.user.id,
        ...(result.productId ? { productId: result.productId } : {}),
        ...(result.itemName ? { itemName: result.itemName } : {}),
      },
    })

    return {
      orderId: result.orderId,
      orderNumber: result.orderNumber,
      checkoutUrl: checkout.checkoutUrl,
    }
  })

// ── Helpers ─────────────────────────────────────────────────────

type WishlistDbClient = Pick<typeof db, 'select'>

/** A wishlist is visible to others only when it is active and its owner shows it on their profile. */
async function isWishlistPublic(client: WishlistDbClient, wishlistId: string) {
  const [row] = await client
    .select({ wishlistEnabled: userProfileSettings.wishlistEnabled })
    .from(wishlists)
    .innerJoin(userProfileSettings, eq(userProfileSettings.userId, wishlists.userId))
    .where(and(eq(wishlists.id, wishlistId), eq(wishlists.isActive, true)))
    .limit(1)
  return !!row?.wishlistEnabled
}

async function ensureShippingAddress(userId: string) {
  const [user] = await db
    .select({ shippingAddress: users.shippingAddress })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1)

  if (!user?.shippingAddress) {
    throw new Error('Please add your shipping address before adding wishlist items')
  }
}
