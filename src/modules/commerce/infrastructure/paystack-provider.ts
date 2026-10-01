import { createHmac, timingSafeEqual } from 'node:crypto'
import type { CommercePaymentWebhook } from '../application/contracts'

type PaystackEvent = {
  event?: unknown
  data?: Record<string, unknown>
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

export function verifyPaystackSignature(body: string, signature: string | null, secret: string) {
  if (!signature) return false
  const expected = Buffer.from(createHmac('sha512', secret).update(body).digest('hex'))
  const received = Buffer.from(signature)
  return expected.length === received.length && timingSafeEqual(expected, received)
}

export function parsePaystackWebhook(input: {
  rawBody: string
  externalEventId: string
  requestId?: string | null
}): CommercePaymentWebhook {
  const event = JSON.parse(input.rawBody) as PaystackEvent
  const data = asRecord(event.data)
  const metadata = asRecord(data.metadata)
  const status = event.event === 'charge.success' || data.status === 'success' ? 'succeeded' : 'failed'
  const amountMinor = typeof data.amount === 'number' ? data.amount : Number(data.amount)
  if (!Number.isFinite(amountMinor) || amountMinor < 0) throw new Error('Invalid payment amount')
  if (typeof data.reference !== 'string' || !data.reference) throw new Error('Missing payment reference')

  return {
    provider: 'paystack',
    externalEventId: input.externalEventId,
    eventType: typeof event.event === 'string' ? event.event : 'unknown',
    providerReference: data.reference,
    status,
    amountMinor,
    currency: typeof data.currency === 'string' ? data.currency : '',
    paidAt: typeof data.paid_at === 'string' ? new Date(data.paid_at) : null,
    metadata,
    payload: { event: event.event ?? null, data },
    requestId: input.requestId,
  }
}
