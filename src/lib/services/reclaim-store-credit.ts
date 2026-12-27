import { and, eq } from 'drizzle-orm'
import type { db } from '../db'
import { giftLinks, orderItems, orders, products } from '../db/schema'
import { creditWalletInTransaction, debitWalletInTransaction } from '../store-credit.functions'
import { isStoreCreditLine, storeCreditValue } from '../store-credit-value'

type Tx = Pick<typeof db, 'select' | 'insert' | 'update'>

/** The refund can't go ahead, for a reason the admin should read. */
export class RefundRefusedError extends Error {}

/** What was taken back for a refund, kept with it so a refund that fails can undo it. */
export type ReclaimedCredit =
  | { kind: 'link'; giftLinkId: string }
  | { kind: 'wallet'; giftLinkId: string; linkStatus: 'claimed' | 'expired'; id: string; userId: string; amount: number }

/** The store credit an order was for, in major units. */
export async function orderStoreCreditValue(tx: Tx, orderId: string): Promise<number> {
  const items = await tx
    .select({
      itemType: orderItems.itemType,
      productType: products.productType,
      storeCreditAmount: orderItems.storeCreditAmount,
      unitPrice: orderItems.unitPrice,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .leftJoin(products, eq(products.id, orderItems.productId))
    .where(eq(orderItems.orderId, orderId))
  return items.filter(isStoreCreditLine).reduce((sum, item) => sum + storeCreditValue(item), 0)
}

/**
 * Takes back the store credit an order gave, before its money is refunded. Otherwise the buyer
 * would have both. Refuses when it can't: spent, or claimed by someone else, whose gift it now is.
 */
export async function reclaimStoreCredit(tx: Tx, orderId: string, amount: number): Promise<ReclaimedCredit | null> {
  const [order] = await tx.select({ status: orders.status, userId: orders.userId }).from(orders).where(eq(orders.id, orderId)).limit(1)
  const [link] = await tx.select().from(giftLinks).where(eq(giftLinks.orderId, orderId)).for('update').limit(1)
  if (!link) {
    // A cancelled order never gives its credit out.
    if (order?.status === 'cancelled') return null
    throw new RefundRefusedError('This order is still being delivered. Try again in a minute.')
  }
  // Taken back by an earlier refund of this order.
  if (link.status === 'cancelled') return null

  if (link.status === 'pending') {
    await tx.update(giftLinks).set({ status: 'cancelled' }).where(eq(giftLinks.id, link.id))
    return { kind: 'link', giftLinkId: link.id }
  }

  // An expired gift went back to the buyer's wallet; a deposit is claimed by the buyer.
  if (link.status === 'claimed' && link.claimedByUserId !== order?.userId) {
    throw new RefundRefusedError('Someone else has claimed this gift, so it can’t be refunded here.')
  }
  const id = crypto.randomUUID()
  try {
    await debitWalletInTransaction(tx, {
      userId: order!.userId,
      amount,
      txType: 'admin_adjustment',
      referenceType: 'payment_refund',
      referenceId: id,
      description: 'Store credit taken back for a refund',
    })
  } catch (cause) {
    throw new RefundRefusedError('The store credit from this order has already been spent.', { cause })
  }
  // Closed as well, so a second partial refund doesn't take the same credit again.
  await tx.update(giftLinks).set({ status: 'cancelled' }).where(eq(giftLinks.id, link.id))
  return { kind: 'wallet', giftLinkId: link.id, linkStatus: link.status, id, userId: order!.userId, amount }
}

/** Undoes reclaimStoreCredit when the provider turns the refund down after all. Safe to repeat. */
export async function restoreStoreCredit(tx: Tx, reclaimed: ReclaimedCredit) {
  await tx
    .update(giftLinks)
    .set({ status: reclaimed.kind === 'link' ? 'pending' : reclaimed.linkStatus })
    .where(and(eq(giftLinks.id, reclaimed.giftLinkId), eq(giftLinks.status, 'cancelled')))
  if (reclaimed.kind === 'link') return

  await creditWalletInTransaction(tx, {
    userId: reclaimed.userId,
    amount: reclaimed.amount,
    txType: 'refund',
    referenceType: 'payment_refund',
    referenceId: reclaimed.id,
    description: 'Store credit returned: the refund didn’t go through',
  })
}
