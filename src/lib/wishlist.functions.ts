import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  wishlists,
  wishlistItems,
  userBankDetails,
  users,
  userProfileSettings,
  products,
  productImages,
  featureFlags,
  orders,
  orderItems,
  payments,
} from './db/schema'
import {
  configuredPaymentProviderId,
  initializePaymentCheckout,
} from './payment-provider'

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
  imageUrl: z.string().max(500).optional(),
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
      .select({ max: wishlistItems.displayOrder })
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, wishlist.id))
      .orderBy(asc(wishlistItems.displayOrder))
      .limit(1)

    const nextOrder = (maxOrder?.max ?? -1) + 1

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
      .select({ max: wishlistItems.displayOrder })
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, wishlist.id))
      .orderBy(asc(wishlistItems.displayOrder))
      .limit(1)

    const nextOrder = (maxOrder?.max ?? -1) + 1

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
    await ensureSession()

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
          price: wishlistItems.price,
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
      if (item.itemType !== 'store') throw new Error('Only store items can be purchased')
      if (item.isFulfilled) throw new Error('This item has already been fulfilled')
      if (!item.price || Number(item.price) <= 0) throw new Error('Item has no valid price')

      const [wishlist] = await tx
        .select({ userId: wishlists.userId })
        .from(wishlists)
        .where(eq(wishlists.id, item.wishlistId))
        .limit(1)

      if (!wishlist) throw new Error('Wishlist not found')
      if (wishlist.userId === session.user.id) throw new Error('You cannot purchase your own wishlist item')

      const [recipient] = await tx
        .select({ shippingAddress: users.shippingAddress })
        .from(users)
        .where(eq(users.id, wishlist.userId))
        .limit(1)

      const amount = Number(item.price).toFixed(2)
      const currencyCode = (item.currencyCode ?? 'NGN').toUpperCase()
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
        })
        .returning({ id: payments.id })

      return {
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
    const { scheduleEvent } = await import('./event-queue')
    await scheduleEvent('stale_order_check', new Date(Date.now() + 30 * 60 * 1000), {
      orderId: result.orderId,
      dedupeKey: result.orderId,
    }, 3, result.orderId).catch(() => {})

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
