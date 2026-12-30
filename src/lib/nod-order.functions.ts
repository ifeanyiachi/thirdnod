import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { and, desc, eq, isNull, ne } from 'drizzle-orm'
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
} from './db/schema'
import { emailedTo, type DeliveryAddress } from './recipient.types'
import { nodEmailState, nodOrderState, whatsAppState } from './nod-order-state'
import { readNodCustomization } from './nod.types'
import { elsewhereLabel } from './shipping-zones'
import { getPlatformSettingValue } from './services/platform-settings'
import { parseUnknownAddressPrice, UNKNOWN_ADDRESS_PRICE_KEY } from './unknown-address'
import { getOrderGifts } from './services/order-gifts'
import { loadSenderGift } from './services/sender-gift'

/** "Island, Lagos", or just "Lagos". */
function placeName(address: DeliveryAddress | null) {
  if (!address) return null
  if (!address.area || address.area === elsewhereLabel(address.state)) return address.state
  return `${address.area}, ${address.state}`
}

/** Delivery when the sender doesn't know the address, or null while the admin hasn't priced it. */
export const getUnknownAddressPrice = createServerFn({ method: 'GET' }).handler(async () =>
  parseUnknownAddressPrice(await getPlatformSettingValue(UNKNOWN_ADDRESS_PRICE_KEY)),
)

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
    const [gift, gifts, copies, delivery, whatsApp, background, swatch, font] = await Promise.all([
      loadSenderGift(orderId, session.user.id),
      getOrderGifts(orderId, row.currencyCode),
      db
        .select({ id: orderItems.id })
        .from(orderItems)
        .where(and(eq(orderItems.orderId, orderId), eq(orderItems.itemType, 'physical_nod'))),
      db
        .select({ status: nodDeliveries.status })
        .from(nodDeliveries)
        .where(and(eq(nodDeliveries.nodId, row.nodId), eq(nodDeliveries.channel, 'email'), isNull(nodDeliveries.giftLinkId)))
        .orderBy(desc(nodDeliveries.createdAt))
        .limit(1)
        .then((r) => r[0] ?? null),
      db
        .select({ status: nodDeliveries.status, awaitingReply: nodDeliveries.awaitingReply })
        .from(nodDeliveries)
        .where(and(eq(nodDeliveries.nodId, row.nodId), eq(nodDeliveries.channel, 'whatsapp'), isNull(nodDeliveries.giftLinkId)))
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
      whatsAppState: whatsAppState(whatsApp),
      total: row.total,
      currencyCode: row.currencyCode,
      // Once it's claimed, the address can be the recipient's own, which isn't the sender's to see.
      deliveryPlace: gift && gift !== 'preparing' && gift.status === 'claimed' ? null : placeName(row.shippingAddress as DeliveryAddress | null),
      gifts,
      /** Its link and password, when there is something to claim. */
      gift,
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
      .select({ id: orders.id, currencyCode: orders.currencyCode, shippingAddress: orders.shippingAddress, awaitingAddress: orders.awaitingAddress })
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
      addressUnknown: order.awaitingAddress,
    }
  })
