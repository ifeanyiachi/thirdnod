import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '../db'
import { orderItems, orders, payments } from '../db/schema'
import { isRefundUnderway, requestPaymentRefund } from '../payment-refund'
import { releaseOrderHolds } from './cancel-order'

/** The order can't be cancelled, for a reason the admin should read. */
export class CancelRefusedError extends Error {}

const CANCELLABLE = ['pending', 'confirmed', 'processing']
const PAID = ['completed', 'partially_refunded']

export type AdminCancelResult = { status: string; paymentStatus: string | null; refund: 'none' | 'pending' | 'done' }

/**
 * Cancels an order that hasn't shipped and gives back its stock and discount. A paid order needs a
 * choice: `full` also returns the money and any wallet credit used, `none` returns neither.
 *
 * The refund goes first. If it's refused, such as for store credit that was already spent, nothing
 * else has changed. A payment that arrives later is refunded by the payment webhook.
 */
export async function cancelOrderByAdmin(input: {
  orderId: string
  refund?: 'full' | 'none'
  reason: string
}): Promise<AdminCancelResult> {
  const { orderId, reason } = input
  const isPaid = PAID.includes((await readOrder(db, orderId)).paymentStatus ?? '')
  if (isPaid && !input.refund) throw new CancelRefusedError('This order is paid. Choose whether to refund it.')

  let refund: AdminCancelResult['refund'] = 'none'
  if (isPaid && input.refund === 'full') {
    refund = 'done'
    const paid = await db
      .select({ id: payments.id, provider: payments.provider, status: payments.status, providerResponse: payments.providerResponse })
      .from(payments)
      .where(and(eq(payments.orderId, orderId), inArray(payments.status, ['completed', 'partially_refunded'])))
    for (const payment of paid) {
      // Paid from the wallet. That comes back below, with the rest of what the order held.
      if (payment.provider !== 'paystack' && payment.provider !== 'bachs') continue
      if (isRefundUnderway(payment)) {
        refund = 'pending'
        continue
      }
      try {
        const result = await requestPaymentRefund({ orderId, paymentId: payment.id, reason })
        if (result.status !== 'succeeded') refund = 'pending'
      } catch (error) {
        const why = error instanceof Error ? error.message : 'The refund failed'
        throw new CancelRefusedError(`Not cancelled: ${why}`, { cause: error })
      }
    }
  }

  return db.transaction(async (tx) => {
    // The payment webhook and cancelUnpaidOrder take these locks in the same order.
    await tx.select({ id: payments.id }).from(payments).where(eq(payments.orderId, orderId)).orderBy(payments.id).for('update')
    // A refund that succeeded has already moved the order to 'refunded'.
    const order = await readOrder(tx, orderId, { lock: true, alsoAllow: refund === 'done' ? 'refunded' : undefined })
    if (!isPaid && PAID.includes(order.paymentStatus ?? '')) {
      throw new CancelRefusedError('This order was just paid. Reload it and choose whether to refund it.')
    }

    const status = order.status === 'refunded' ? 'refunded' : 'cancelled'
    const paymentStatus = !isPaid ? 'failed' : refund === 'done' ? 'refunded' : order.paymentStatus
    await tx.update(orders).set({ status, paymentStatus, updatedAt: new Date() }).where(eq(orders.id, orderId))
    if (!isPaid) {
      await tx
        .update(payments)
        .set({ status: 'failed', updatedAt: new Date() })
        .where(and(eq(payments.orderId, orderId), eq(payments.status, 'pending')))
    }
    if (isPaid && input.refund === 'full') {
      // The wallet credit itself is returned below.
      await tx
        .update(payments)
        .set({ status: 'refunded', refundAmount: sql`${payments.amount}`, refundReason: reason, refundedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(payments.orderId, orderId), eq(payments.provider, 'store_credit'), eq(payments.status, 'completed')))
    }
    await tx.update(orderItems).set({ fulfillmentStatus: 'cancelled', updatedAt: new Date() }).where(eq(orderItems.orderId, orderId))
    await releaseOrderHolds(tx, { ...order, id: orderId }, {
      returnCredit: !isPaid || input.refund === 'full',
      creditDescription: `Refund from cancelled order #${order.orderNumber}`,
    })
    return { status, paymentStatus, refund }
  })
}

type Client = Pick<typeof db, 'select'>

/** The order, if it can still be cancelled. */
async function readOrder(client: Client, orderId: string, options: { lock?: boolean; alsoAllow?: string } = {}) {
  const query = client
    .select({
      status: orders.status,
      paymentStatus: orders.paymentStatus,
      userId: orders.userId,
      orderNumber: orders.orderNumber,
      discountCodeId: orders.discountCodeId,
      storeCreditApplied: orders.storeCreditApplied,
    })
    .from(orders)
    .where(eq(orders.id, orderId))
  const [order] = await (options.lock ? query.for('update') : query)
  if (!order) throw new CancelRefusedError('Order not found')
  const status = order.status ?? 'pending'
  if (!CANCELLABLE.includes(status) && status !== options.alsoAllow) {
    throw new CancelRefusedError(`This order is already ${status}, so it can’t be cancelled.`)
  }
  const items = await client.select({ status: orderItems.fulfillmentStatus }).from(orderItems).where(eq(orderItems.orderId, orderId))
  if (items.some((item) => item.status === 'shipped' || item.status === 'delivered')) {
    throw new CancelRefusedError('Part of this order has shipped, so it can’t be cancelled. Refund the payment instead.')
  }
  // Set together with giving everything back, so a second cancellation can't do that again.
  if (items.some((item) => item.status === 'cancelled')) throw new CancelRefusedError('This order was just cancelled.')
  return order
}
