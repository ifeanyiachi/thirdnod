import { and, desc, eq, ne, notInArray } from 'drizzle-orm'
import { db } from '../db'
import { giftLinks, nodDeliveries, orderItems, orders, products } from '../db/schema'
import { env } from '../env'
import { giftStatus } from '../gift-status'
import { isStoreCreditLine } from '../store-credit-value'

/** What a nod's recipient can be told about its gift, never what it is. */
export type NodGift =
  /** They claim it with a link. Null for the moment between the payment and the link being made. */
  | { kind: 'claim'; url: string | null; needsAddress: boolean; /** Its sender had us send the password. */ passwordComing: boolean }
  /** The sender gave the address, or they already claimed it. */
  | { kind: 'delivery' }
  /** In a group card, which shows it. */
  | { kind: 'inside' }

/** The gift paid for with a nod, or null when there is none left to tell its recipient about. */
export async function findGiftForRecipient(nodId: string): Promise<NodGift | null> {
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      awaitingAddress: orders.awaitingAddress,
      giftLinkId: giftLinks.id,
      token: giftLinks.token,
      linkStatus: giftLinks.status,
      expiresAt: giftLinks.expiresAt,
    })
    .from(orders)
    .leftJoin(giftLinks, eq(giftLinks.orderId, orders.id))
    .where(and(eq(orders.nodId, nodId), eq(orders.paymentStatus, 'completed'), notInArray(orders.status, ['cancelled', 'refunded'])))
    .orderBy(desc(orders.createdAt))
    .limit(1)
  if (!order) return null

  // A printed copy of the nod isn't a gift.
  const gifts = await db
    .select({ itemType: orderItems.itemType, productType: products.productType })
    .from(orderItems)
    .leftJoin(products, eq(products.id, orderItems.productId))
    .where(and(eq(orderItems.orderId, order.id), ne(orderItems.itemType, 'physical_nod')))
  if (gifts.length === 0) return null

  if (!order.linkStatus) {
    return order.awaitingAddress || gifts.some(isStoreCreditLine) ? { kind: 'claim', url: null, needsAddress: order.awaitingAddress, passwordComing: false } : { kind: 'delivery' }
  }
  const status = giftStatus(order.linkStatus, order)
  if (status === 'pending' && order.expiresAt! > new Date()) {
    const [password] = await db
      .select({ id: nodDeliveries.id })
      .from(nodDeliveries)
      .where(and(eq(nodDeliveries.giftLinkId, order.giftLinkId!), ne(nodDeliveries.status, 'failed')))
      .limit(1)
    return { kind: 'claim', url: `${env.APP_URL}/gift/${order.token}`, needsAddress: order.awaitingAddress, passwordComing: !!password }
  }
  // Store credit they claimed is already theirs; goods are still coming.
  return !order.awaitingAddress && gifts.some((gift) => !isStoreCreditLine(gift)) ? { kind: 'delivery' } : null
}
