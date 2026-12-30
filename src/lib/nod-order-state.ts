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

/**
 * 'sending' covers waiting its turn: WhatsApp messages go out one at a time. 'waiting' is on the
 * recipient: we ask them to reply YES, and only then send the link. 'limited' is the sender's own
 * daily limit, 'number-limited' the one for this recipient.
 */
export type WhatsAppState = 'sent' | 'sending' | 'waiting' | 'failed' | 'limited' | 'number-limited'

/** How a nod's WhatsApp message went, from its nod_deliveries row. Null when we didn't send one. */
export function whatsAppState(delivery: { status: string | null; awaitingReply: boolean } | null | undefined): WhatsAppState | null {
  if (!delivery) return null
  if (delivery.status === 'failed') return 'failed'
  if (delivery.awaitingReply) return 'waiting'
  return delivery.status === 'pending' ? 'sending' : 'sent'
}

export type WhatsAppProgress = 'sent' | 'delivered' | 'read' | 'opened'

/** How far a nod got once its link went out on WhatsApp. Null before that, or when it failed. */
export function whatsAppProgress(
  delivery: { status: string | null; awaitingReply: boolean; readAt: Date | null; openedAt: Date | null } | null | undefined,
): WhatsAppProgress | null {
  if (!delivery || whatsAppState(delivery) !== 'sent') return null
  if (delivery.openedAt) return 'opened'
  if (delivery.readAt) return 'read'
  return delivery.status === 'delivered' ? 'delivered' : 'sent'
}
