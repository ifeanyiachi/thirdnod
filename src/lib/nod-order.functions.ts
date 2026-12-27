import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, ne } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  designAssets,
  fonts,
  nodDeliveries,
  nodRecipients,
  nods,
  nodSwatches,
  orderItems,
  orders,
  productImages,
  products,
  productVariants,
} from './db/schema'
import type { GiftItem } from './gift-cart.types'
import { emailedTo, type DeliveryAddress } from './recipient.types'
import { nodEmailState, nodOrderState } from './nod-order-state'
import { readNodCustomization } from './nod.types'
import { elsewhereLabel } from './shipping-zones'

async function getOrderGifts(orderId: string, currencyCode: string): Promise<GiftItem[]> {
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

/** "Island, Lagos", or just "Lagos". */
function placeName(address: DeliveryAddress | null) {
  if (!address) return null
  if (!address.area || address.area === elsewhereLabel(address.state)) return address.state
  return `${address.area}, ${address.state}`
}

/** What the sender comes back to after paying: whether their nod is out, and what it was. */
export const getNodOrder = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: orderId }) => {
    const session = await ensureSession()

    const [row] = await db
      .select({
        nodId: nods.id,
        slug: nods.slug,
        nodStatus: nods.status,
        publishedAt: nods.publishedAt,
        message: nods.messageBody,
        customization: nods.customization,
        recipientName: nodRecipients.recipientName,
        email: nodRecipients.email,
        recipientUserId: nodRecipients.recipientUserId,
        phoneNumber: nodRecipients.phoneNumber,
        total: orders.total,
        currencyCode: orders.currencyCode,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        shippingAddress: orders.shippingAddress,
      })
      .from(orders)
      .innerJoin(nods, eq(nods.id, orders.nodId))
      .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
      .where(and(eq(orders.id, orderId), eq(orders.userId, session.user.id), eq(nods.senderId, session.user.id)))
      .limit(1)
    if (!row) return null

    const { backgroundId, swatchId, fontId } = readNodCustomization(row.customization)
    const [gifts, copies, delivery, background, swatch, font] = await Promise.all([
      getOrderGifts(orderId, row.currencyCode),
      db
        .select({ id: orderItems.id })
        .from(orderItems)
        .where(and(eq(orderItems.orderId, orderId), eq(orderItems.itemType, 'physical_nod'))),
      db
        .select({ status: nodDeliveries.status })
        .from(nodDeliveries)
        .where(and(eq(nodDeliveries.nodId, row.nodId), eq(nodDeliveries.channel, 'email')))
        .orderBy(desc(nodDeliveries.createdAt))
        .limit(1)
        .then((r) => r[0] ?? null),
      backgroundId
        ? db
            .select({ colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl })
            .from(designAssets)
            .where(eq(designAssets.id, backgroundId))
            .then((r) => r[0] ?? null)
        : null,
      swatchId
        ? db
            .select({ previewUrl: nodSwatches.previewUrl, colorHex: nodSwatches.colorHex })
            .from(nodSwatches)
            .where(eq(nodSwatches.id, swatchId))
            .then((r) => r[0] ?? null)
        : null,
      fontId
        ? db
            .select({ familyName: fonts.familyName, fileUrl: fonts.fileUrl })
            .from(fonts)
            .where(eq(fonts.id, fontId))
            .then((r) => r[0] ?? null)
        : null,
    ])

    const { env } = await import('./env')
    return {
      state: nodOrderState({ ...row, published: row.nodStatus === 'published' }),
      nodId: row.nodId,
      nodUrl: `${env.APP_URL}/n/${row.slug ?? row.nodId}`,
      message: row.message,
      recipientName: row.recipientName ?? '',
      email: emailedTo({ email: row.email ?? '', recipientUserId: row.recipientUserId }),
      emailState: nodEmailState(delivery?.status, row.publishedAt),
      phoneNumber: row.phoneNumber ?? '',
      total: row.total,
      currencyCode: row.currencyCode,
      deliveryPlace: placeName(row.shippingAddress as DeliveryAddress | null),
      gifts,
      hasCopy: copies.length > 0,
      theme: { background, swatch, font },
    }
  })

/**
 * The gifts and address of a draft's latest unpaid order. Placing an order empties the
 * nod's cart, so a sender back from an unfinished payment gets them from here.
 */
export const getUnpaidNodOrder = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: nodId }) => {
    const session = await ensureSession()
    const [order] = await db
      .select({ id: orders.id, currencyCode: orders.currencyCode, shippingAddress: orders.shippingAddress })
      .from(orders)
      .innerJoin(nods, eq(nods.id, orders.nodId))
      .where(
        and(
          eq(orders.nodId, nodId),
          eq(orders.userId, session.user.id),
          eq(nods.senderId, session.user.id),
          eq(nods.status, 'draft'),
          ne(orders.paymentStatus, 'completed'),
        ),
      )
      .orderBy(desc(orders.createdAt))
      .limit(1)
    if (!order) return null
    return {
      gifts: await getOrderGifts(order.id, order.currencyCode),
      address: order.shippingAddress as DeliveryAddress | null,
    }
  })
