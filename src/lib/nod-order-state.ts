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

export type NodEmailState = 'sent' | 'sending' | 'failed'

/** An email with no recorded result after this long was cut off before it went out. */
const EMAIL_RESULT_WAIT_MS = 60_000

/** How the email of a published nod went, from its nod_deliveries status. */
export function nodEmailState(status: string | null | undefined, publishedAt: Date | null, now = new Date()): NodEmailState {
  if (status === 'sent' || status === 'delivered') return 'sent'
  if (status === 'failed') return 'failed'
  return publishedAt && now.getTime() - publishedAt.getTime() > EMAIL_RESULT_WAIT_MS ? 'failed' : 'sending'
}
