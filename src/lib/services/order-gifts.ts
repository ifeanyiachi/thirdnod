import { and, eq } from 'drizzle-orm'
import { db } from '../db'
import { orderItems, productImages, products, productVariants } from '../db/schema'
import type { GiftItem } from '../gift-cart.types'

/** The gifts on an order. A printed copy of the nod isn't one: it has no product. */
export async function getOrderGifts(orderId: string, currencyCode: string): Promise<GiftItem[]> {
  const rows = await db
    .select({
      id: orderItems.id,
      productId: products.id,
      productName: products.name,
      productSlug: products.slug,
      imageUrl: productImages.imageUrl,
      variantId: orderItems.variantId,
      variantName: productVariants.name,
      unitPrice: orderItems.unitPrice,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .innerJoin(products, eq(orderItems.productId, products.id))
    .leftJoin(productVariants, eq(orderItems.variantId, productVariants.id))
    .leftJoin(productImages, and(eq(productImages.productId, products.id), eq(productImages.isPrimary, true)))
    .where(eq(orderItems.orderId, orderId))
  return rows.map((row) => ({ ...row, currencyCode, originalPrice: null }))
}
