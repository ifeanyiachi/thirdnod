import { eq, inArray, sql } from 'drizzle-orm'
import type { db } from '../db'
import { orderItems, orders, payments } from '../db/schema'
import { creditWalletInTransaction } from '../store-credit.functions'
import { releaseOrderHolds } from './cancel-order'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/**
 * Nobody claimed a gift that was waiting for an address: everything paid and not yet refunded goes to
 * the buyer's wallet, and the stock goes back. The payments are closed as refunded, so the same money
 * can't also go back to a card. Call it once, with the order's payments locked.
 */
export async function returnUnclaimedOrder(tx: Tx, orderId: string, paid: (typeof payments.$inferSelect)[]) {
  const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update')
  // Settled by an admin already.
  if (!order || order.status === 'cancelled' || order.status === 'refunded') return

  const open = paid.filter((p) => p.status === 'completed' || p.status === 'partially_refunded')
  const amount = open.reduce((sum, p) => sum + Number(p.amount) - Number(p.refundAmount ?? 0), 0)
  if (amount > 0) {
    await creditWalletInTransaction(tx, {
      userId: order.userId,
      amount,
      txType: 'refund',
      referenceType: 'gift_link_expired_order',
      referenceId: order.id,
      description: `Gift not claimed: order #${order.orderNumber}`,
    })
  }

  const now = new Date()
  if (open.length > 0) {
    await tx
      .update(payments)
      .set({ status: 'refunded', refundAmount: sql`${payments.amount}`, refundReason: 'Gift not claimed: returned to the wallet', refundedAt: now, updatedAt: now })
      .where(inArray(payments.id, open.map((p) => p.id)))
  }
  await tx.update(orders).set({ status: 'refunded', paymentStatus: 'refunded', updatedAt: now }).where(eq(orders.id, orderId))
  await tx.update(orderItems).set({ fulfillmentStatus: 'cancelled', updatedAt: now }).where(eq(orderItems.orderId, orderId))
  // The wallet credit used is part of what was returned above.
  await releaseOrderHolds(tx, order, { returnCredit: false, creditDescription: '' })
}
