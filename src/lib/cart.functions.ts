import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, isNull, inArray, ne, sum, sql, or } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import { assertOwnDraftNod } from './nod-ownership'
import {
  carts,
  cartItems,
  products,
  productVariants,
  productImages,
  vendors,
} from './db/schema'

async function resolveProductPrice(productId: string, variantId: string | null): Promise<string> {
  const [product] = await db
    .select({
      basePrice: products.basePrice,
      salePrice: products.salePrice,
      status: products.status,
      stockQuantity: products.stockQuantity,
    })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1)

  if (!product) throw new Error('Product not found')
  if (product.status !== 'active') throw new Error('Product is not available')

  let price = Number(product.salePrice && Number(product.salePrice) < Number(product.basePrice)
    ? product.salePrice
    : product.basePrice)

  if (variantId) {
    const [variant] = await db
      .select({
        priceAdjustment: productVariants.priceAdjustment,
        isActive: productVariants.isActive,
        productId: productVariants.productId,
      })
      .from(productVariants)
      .where(eq(productVariants.id, variantId))
      .limit(1)

    if (!variant) throw new Error('Variant not found')
    if (!variant.isActive) throw new Error('Variant is not available')
    if (variant.productId !== productId) throw new Error('Variant does not belong to this product')

    price += Number(variant.priceAdjustment ?? 0)
  }

  return price.toFixed(2)
}

async function findActiveCart(userId: string) {
  const [cart] = await db
    .select({ id: carts.id })
    .from(carts)
    .where(and(eq(carts.userId, userId), isNull(carts.nodId)))
    .orderBy(sql`${carts.createdAt} desc`)
    .limit(1)
  return cart ?? null
}

export const getActiveCart = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const cart = await findActiveCart(session.user.id)
    if (!cart) return null

    const rows = await db
      .select({
        cartItemId: cartItems.id,
        productId: products.id,
        productName: products.name,
        productSlug: products.slug,
        basePrice: products.basePrice,
        salePrice: products.salePrice,
        productType: products.productType,
        currencyCode: vendors.currencyCode,
        variantId: cartItems.variantId,
        variantName: productVariants.name,
        variantPriceAdj: productVariants.priceAdjustment,
        unitPrice: cartItems.unitPrice,
        quantity: cartItems.quantity,
        imageUrl: productImages.imageUrl,
      })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .leftJoin(
        vendors,
        and(
          eq(products.vendorId, vendors.id),
          or(eq(products.vendorId, vendors.id), isNull(products.vendorId)),
        ),
      )
      .leftJoin(
        productVariants,
        eq(cartItems.variantId, productVariants.id),
      )
      .leftJoin(
        productImages,
        and(
          eq(productImages.productId, products.id),
          eq(productImages.isPrimary, true),
        ),
      )
      .where(eq(cartItems.cartId, cart.id))

    const items = rows.map((r) => ({
      id: r.cartItemId,
      productId: r.productId,
      productName: r.productName,
      productSlug: r.productSlug,
      imageUrl: r.imageUrl ?? null,
      currencyCode: r.currencyCode ?? 'NGN',
      variantId: r.variantId ?? null,
      variantName: r.variantName ?? null,
      unitPrice: r.unitPrice,
      originalPrice: r.salePrice ? r.basePrice : null,
      quantity: r.quantity,
      isStoreCredit: r.productType === 'store_credit',
    }))

    // Store credit is delivered online, so only other items need a delivery option.
    return { cartId: cart.id, items, needsDelivery: rows.some((r) => r.productType !== 'store_credit') }
  },
)

const MAX_ITEM_QUANTITY = 99

const addToCartSchema = z.object({
  productId: z.uuid(),
  variantId: z.uuid().nullable().optional(),
  quantity: z.number().int().positive().max(MAX_ITEM_QUANTITY),
})

export const addToCart = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addToCartSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const unitPrice = await resolveProductPrice(data.productId, data.variantId ?? null)

    let cart = await findActiveCart(userId)
    if (!cart) {
      const [newCart] = await db
        .insert(carts)
        .values({ userId })
        .onConflictDoUpdate({
          target: [carts.userId, carts.nodId],
          set: { updatedAt: new Date() },
        })
        .returning({ id: carts.id })
      cart = newCart!
    }

    const existing = await db
      .select({ id: cartItems.id, quantity: cartItems.quantity })
      .from(cartItems)
      .where(
        and(
          eq(cartItems.cartId, cart.id),
          eq(cartItems.productId, data.productId),
          data.variantId
            ? eq(cartItems.variantId, data.variantId)
            : isNull(cartItems.variantId),
        ),
      )
      .limit(1)

    if (existing.length > 0) {
      const newQuantity = existing[0]!.quantity + data.quantity
      if (newQuantity > MAX_ITEM_QUANTITY) throw new Error(`Maximum quantity is ${MAX_ITEM_QUANTITY}`)
      await db
        .update(cartItems)
        .set({
          quantity: newQuantity,
          unitPrice,
          updatedAt: new Date(),
        })
        .where(eq(cartItems.id, existing[0]!.id))
    } else {
      await db.insert(cartItems).values({
        cartId: cart.id,
        itemType: 'shop_product',
        productId: data.productId,
        variantId: data.variantId ?? null,
        quantity: data.quantity,
        unitPrice,
      })
    }

    await db
      .update(carts)
      .set({ updatedAt: new Date() })
      .where(eq(carts.id, cart.id))

    return { ok: true }
  })

const addStoreCreditToCartSchema = z.object({
  productId: z.uuid(),
  storeCreditAmount: z.number().positive(),
})

export const addStoreCreditToCart = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addStoreCreditToCartSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [product] = await db
      .select({
        id: products.id,
        status: products.status,
        productType: products.productType,
        basePrice: products.basePrice,
        isCustomAmount: products.isCustomAmount,
        customAmountMax: products.customAmountMax,
      })
      .from(products)
      .where(eq(products.id, data.productId))
      .limit(1)

    if (!product) throw new Error('Product not found')
    if (product.status !== 'active') throw new Error('Product is not available')
    if (product.productType !== 'store_credit') throw new Error('Not a store credit product')

    let amount: number
    if (product.isCustomAmount) {
      amount = data.storeCreditAmount
      if (product.customAmountMax && amount > Number(product.customAmountMax)) {
        throw new Error(`Amount exceeds maximum of ${product.customAmountMax}`)
      }
    } else {
      amount = Number(product.basePrice)
    }

    const unitPrice = amount.toFixed(2)

    let cart = await findActiveCart(userId)
    if (!cart) {
      const [newCart] = await db
        .insert(carts)
        .values({ userId })
        .onConflictDoUpdate({
          target: [carts.userId, carts.nodId],
          set: { updatedAt: new Date() },
        })
        .returning({ id: carts.id })
      cart = newCart!
    }

    await db.insert(cartItems).values({
      cartId: cart.id,
      itemType: 'store_credit',
      productId: data.productId,
      quantity: 1,
      unitPrice,
      storeCreditAmount: unitPrice,
    })

    await db
      .update(carts)
      .set({ updatedAt: new Date() })
      .where(eq(carts.id, cart.id))

    return { ok: true }
  })

const updateCartItemQuantitySchema = z.object({
  cartItemId: z.uuid(),
  quantity: z.number().int().positive().max(MAX_ITEM_QUANTITY),
})

export const updateCartItemQuantity = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateCartItemQuantitySchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    const [item] = await db
      .select({ cartId: cartItems.cartId })
      .from(cartItems)
      .innerJoin(carts, eq(carts.id, cartItems.cartId))
      .where(
        and(eq(cartItems.id, data.cartItemId), eq(carts.userId, session.user.id)),
      )
      .limit(1)

    if (!item) throw new Error('Cart item not found')

    await db
      .update(cartItems)
      .set({ quantity: data.quantity, updatedAt: new Date() })
      .where(eq(cartItems.id, data.cartItemId))

    await db
      .update(carts)
      .set({ updatedAt: new Date() })
      .where(eq(carts.id, item.cartId))

    return { ok: true }
  })

const removeCartItemSchema = z.object({
  cartItemId: z.uuid(),
})

export const removeCartItem = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => removeCartItemSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    const [item] = await db
      .select({ cartId: cartItems.cartId })
      .from(cartItems)
      .innerJoin(carts, eq(carts.id, cartItems.cartId))
      .where(
        and(eq(cartItems.id, data.cartItemId), eq(carts.userId, session.user.id)),
      )
      .limit(1)

    if (!item) throw new Error('Cart item not found')

    await db.delete(cartItems).where(eq(cartItems.id, data.cartItemId))

    await db
      .update(carts)
      .set({ updatedAt: new Date() })
      .where(eq(carts.id, item.cartId))

    return { ok: true }
  })

export const clearCart = createServerFn({ method: 'POST' }).handler(
  async () => {
    const session = await ensureSession()
    const cart = await findActiveCart(session.user.id)
    if (!cart) return { ok: true }

    await db.delete(cartItems).where(eq(cartItems.cartId, cart.id))
    await db.delete(carts).where(eq(carts.id, cart.id))

    return { ok: true }
  },
)

const syncNodGiftCartSchema = z.object({
  nodId: z.uuid(),
  items: z.array(
    z.object({
      productId: z.uuid(),
      variantId: z.uuid().nullable(),
      quantity: z.number().int().positive().max(MAX_ITEM_QUANTITY),
    }),
  ),
})

export const syncNodGiftCart = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => syncNodGiftCartSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id
    await assertOwnDraftNod(userId, data.nodId)

    const resolvedItems = await Promise.all(
      data.items.map(async (item) => ({
        ...item,
        unitPrice: await resolveProductPrice(item.productId, item.variantId),
      })),
    )
    // Store credit is delivered online, so a cart of only that asks for no address.
    const goods = data.items.length === 0 ? [] : await db
      .select({ id: products.id })
      .from(products)
      .where(and(inArray(products.id, data.items.map((i) => i.productId)), ne(products.productType, 'store_credit')))
      .limit(1)
    const synced = { ok: true, needsDelivery: goods.length > 0 }

    const [existing] = await db
      .select({ id: carts.id })
      .from(carts)
      .where(and(eq(carts.userId, userId), eq(carts.nodId, data.nodId)))
      .limit(1)

    if (existing) {
      await db.delete(cartItems).where(eq(cartItems.cartId, existing.id))
      if (resolvedItems.length === 0) {
        await db.delete(carts).where(eq(carts.id, existing.id))
        return synced
      }
      await db.insert(cartItems).values(
        resolvedItems.map((item) => ({
          cartId: existing.id,
          itemType: 'shop_product' as const,
          productId: item.productId,
          variantId: item.variantId,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
        })),
      )
      await db
        .update(carts)
        .set({ updatedAt: new Date() })
        .where(eq(carts.id, existing.id))
      return synced
    }

    if (resolvedItems.length === 0) return synced

    const [newCart] = await db
      .insert(carts)
      .values({ userId, nodId: data.nodId })
      .onConflictDoUpdate({
        target: [carts.userId, carts.nodId],
        set: { updatedAt: new Date() },
      })
      .returning({ id: carts.id })

    await db.insert(cartItems).values(
      resolvedItems.map((item) => ({
        cartId: newCart!.id,
        itemType: 'shop_product' as const,
        productId: item.productId,
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
      })),
    )

    return synced
  })

export const getCartItemCount = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const cart = await findActiveCart(session.user.id)
    if (!cart) return 0

    const [result] = await db
      .select({ total: sum(cartItems.quantity) })
      .from(cartItems)
      .where(eq(cartItems.cartId, cart.id))

    return Number(result?.total ?? 0)
  },
)
