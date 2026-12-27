import { createHmac, timingSafeEqual } from 'node:crypto'
import type {
  NormalizedPaymentStatus,
  NormalizedPaymentRefundWebhook,
  PaymentProvider,
} from '../../shared/payments'
import type { PaymentProviderConfiguration } from './payment-provider-registry'

type BachsProviderOptions = PaymentProviderConfiguration & {
  fetch?: typeof fetch
  now?: () => number
}

type BachsEvent = {
  id?: unknown
  type?: unknown
  created_at?: unknown
  data?: unknown
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function asString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
}

function asAmount(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value.toFixed(2)
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) return value.trim()
  return '0.00'
}

function asDate(value: unknown) {
  if (typeof value !== 'string') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function getMetadata(data: Record<string, unknown>) {
  return asRecord(
    data.metadata
      ?? asRecord(data.checkout).metadata
      ?? asRecord(data.collection).metadata,
  )
}

function getTimestamp(input: { v2: string | null; legacy: string | null }) {
  const v2Timestamp = input.v2?.split(',')
    .map((part) => part.trim())
    .find((part) => part.startsWith('t='))
    ?.slice(2)
  const timestamp = v2Timestamp ?? input.legacy
  if (!timestamp || !/^\d+$/.test(timestamp)) return null
  return Number(timestamp)
}

function safeEqualHex(expected: string, received: string) {
  const expectedBuffer = Buffer.from(expected.toLowerCase(), 'utf8')
  const receivedBuffer = Buffer.from(received.toLowerCase(), 'utf8')
  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer)
}

function verifySignature(input: {
  rawBody: string
  headers: Headers
  secret: string
  toleranceSeconds: number
  now: () => number
}) {
  const v2 = input.headers.get('x-bachs-signature-v2')
  const legacy = input.headers.get('x-bachs-signature')
  const timestampHeader = input.headers.get('x-bachs-timestamp')
  const timestamp = getTimestamp({ v2, legacy: timestampHeader })
  if (timestamp === null || Math.abs(input.now() - timestamp) > input.toleranceSeconds) return false

  const expected = createHmac('sha256', input.secret)
    .update(`${timestamp}.${input.rawBody}`, 'utf8')
    .digest('hex')

  if (v2) {
    const signatures = v2
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.startsWith('v1='))
      .map((part) => part.slice(3))
    return signatures.some((signature) => safeEqualHex(expected, signature))
  }

  return legacy ? safeEqualHex(expected, legacy) : false
}

function statusForEvent(eventType: string, data: Record<string, unknown>): NormalizedPaymentStatus {
  switch (eventType) {
    case 'collection.succeeded':
      return 'succeeded'
    // Sent as well as collection.succeeded, but the only event promised for a transfer that lands
    // after checkout.expired. Whichever comes second finds the payment already completed.
    case 'checkout.completed':
      return data.payment_status === 'paid' ? 'succeeded' : 'incomplete'
    case 'collection.failed':
      return 'failed'
    case 'collection.underpaid':
      return 'underpaid'
    case 'collection.overpaid':
      return 'overpaid'
    case 'checkout.expired':
      return 'incomplete'
    default:
      return 'incomplete'
  }
}

function refundStatusForEvent(eventType: string, data: Record<string, unknown>) {
  const event = eventType.toLowerCase()
  if (event.includes('failed') || event.includes('rejected')) return 'failed' as const
  if (event.includes('succeeded') || event.includes('completed')) return 'succeeded' as const
  const status = asString(data.status)?.toLowerCase()
  if (status === 'failed' || status === 'rejected') return 'failed' as const
  if (status === 'success' || status === 'succeeded' || status === 'completed') return 'succeeded' as const
  return 'pending' as const
}

function apiUrl(baseUrl: string, path: string) {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

async function readJson(response: Response) {
  const text = await response.text()
  if (!text) return {}
  try {
    return JSON.parse(text) as unknown
  } catch {
    throw new Error('Bachs returned an invalid JSON response')
  }
}

function errorMessage(payload: unknown, fallback: string) {
  const record = asRecord(payload)
  return asString(record.message) ?? asString(record.detail) ?? asString(record.error) ?? fallback
}

export function createBachsPaymentProvider(options: BachsProviderOptions): PaymentProvider {
  const request = options.fetch ?? fetch
  const now = options.now ?? (() => Math.floor(Date.now() / 1000))

  return {
    id: 'bachs',

    async createCheckout(input) {
      const response = await request(apiUrl(options.apiBaseUrl, '/v1/checkout-sessions'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': input.localPaymentId,
        },
        body: JSON.stringify({
          pricing: {
            currency: input.currency.toUpperCase(),
            amount: input.amount,
          },
          customer: { email: input.customerEmail },
          success_url: input.returnUrl,
          cancel_url: input.cancelUrl,
          reference: input.localPaymentId,
          expires_in_minutes: input.expiresInMinutes,
          metadata: {
            ...input.metadata,
            orderId: input.metadata.orderId ?? input.localOrderId,
            paymentId: input.metadata.paymentId ?? input.localPaymentId,
          },
        }),
      })

      const payload = await readJson(response)
      if (!response.ok) throw new Error(errorMessage(payload, `Bachs checkout failed with status ${response.status}`))

      const data = asRecord(payload)
      const checkoutId = asString(data.checkout_id)
      const checkoutUrl = asString(data.checkout_url)
      if (!checkoutId || !checkoutUrl) throw new Error('Bachs checkout response is missing checkout_id or checkout_url')

      return {
        checkoutUrl,
        providerCheckoutId: checkoutId,
        providerReference: asString(data.reference) ?? asString(data.charge_id),
      }
    },

    verifyWebhook(input) {
      return verifySignature({
        rawBody: input.rawBody,
        headers: input.headers,
        secret: options.webhookSecret,
        toleranceSeconds: options.webhookToleranceSeconds,
        now,
      })
    },

    parseWebhook(input) {
      const event = JSON.parse(input.rawBody) as BachsEvent
      const externalEventId = asString(event.id)
      const eventType = asString(event.type)
      if (!externalEventId) throw new Error('Missing Bachs event id')
      if (!eventType) throw new Error('Missing Bachs event type')
      if (eventType.toLowerCase().startsWith('refund.')) return []

      const data = asRecord(event.data)
      const metadata = getMetadata(data)
      const status = statusForEvent(eventType, data)
      const providerPaymentId = asString(data.charge_id)
        ?? asString(asRecord(data.charge).id)
        ?? asString(data.payment_id)
        ?? asString(data.checkout_id)
        ?? asString(data.reference)
        ?? externalEventId
      const providerCheckoutId = asString(data.checkout_id)
      const localPaymentId = asString(metadata.paymentId) ?? asString(metadata.payment_id)
      const localOrderId = asString(metadata.orderId) ?? asString(metadata.order_id)
      const reference = asString(data.reference) ?? providerPaymentId
      const paidAt = asDate(data.paid_at) ?? (
        status === 'succeeded' ? asDate(event.created_at) : null
      )

      return [{
        provider: 'bachs',
        externalEventId,
        eventType,
        providerPaymentId,
        providerReference: reference,
        providerCheckoutId,
        localPaymentId,
        localOrderId,
        status,
        // Someone who paid too much has still paid for the order.
        amount: asAmount(asString(data.status)?.toUpperCase() === 'OVERPAID' ? data.expected_amount ?? data.amount : data.amount),
        currency: (asString(data.currency) ?? '').toUpperCase(),
        paidAt,
        metadata,
        payload: { ...event, data: { ...data, reference } },
      }]
    },

    parseRefundWebhook(input): NormalizedPaymentRefundWebhook[] {
      const event = JSON.parse(input.rawBody) as BachsEvent
      const externalEventId = asString(event.id)
      const eventType = asString(event.type)
      if (!externalEventId || !eventType || !eventType.toLowerCase().startsWith('refund.')) return []

      const data = asRecord(event.data)
      const providerRefundId = asString(data.refund_id) ?? asString(data.id)
      if (!providerRefundId) throw new Error('Missing Bachs refund id')

      return [{
        provider: 'bachs',
        externalEventId,
        eventType,
        providerRefundId,
        providerPaymentId: asString(data.charge_id) ?? asString(data.payment_id),
        status: refundStatusForEvent(eventType, data),
        amount: asString(data.amount),
        currency: asString(data.currency)?.toUpperCase() ?? null,
        payload: { ...event, data },
      }]
    },

    async refund(input) {
      const { idempotencyKey } = input
      const response = await request(apiUrl(options.apiBaseUrl, '/v1/refunds'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          charge_id: input.providerPaymentId,
          reference: idempotencyKey,
          idempotency_key: idempotencyKey,
          ...(input.amount ? { amount: input.amount } : {}),
          currency: (input.currency ?? 'NGN').toUpperCase(),
          ...(input.reason ? { reason: input.reason } : {}),
        }),
      })

      const payload = await readJson(response)
      if (!response.ok) throw new Error(errorMessage(payload, `Bachs refund failed with status ${response.status}`))

      const data = asRecord(payload)
      const providerRefundId = asString(data.refund_id)
      const status = asString(data.status)?.toLowerCase()
      if (!providerRefundId) throw new Error('Bachs refund response is missing refund_id')
      if (status === 'failed') throw new Error('Bachs refund was rejected')

      return {
        providerRefundId,
        status: status === 'success' || status === 'succeeded' || status === 'paid'
          ? 'succeeded'
          : 'pending',
      }
    },
  }
}

export { verifySignature as verifyBachsSignature }
