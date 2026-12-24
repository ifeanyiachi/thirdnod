export type NodOrderState = 'sent' | 'failed' | 'confirming'

/**
 * Where a nod's order stands after checkout. The payment webhook marks the order paid and
 * then publishes the nod, so a paid order whose nod isn't out yet is still "confirming".
 */
export function nodOrderState(order: { status: string | null; paymentStatus: string | null; published: boolean }): NodOrderState {
  if (order.paymentStatus === 'failed' || (order.status === 'cancelled' && order.paymentStatus !== 'completed')) return 'failed'
  if (order.paymentStatus === 'pending' || !order.published) return 'confirming'
  return 'sent'
}
