import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { CommercePaymentWebhook } from '../application/contracts'
import { parseMajorAmountToMinor } from '../domain/payment'
import type { NormalizedPaymentWebhook, PaymentProvider } from '../../shared/payments'
import type { PaymentProviderConfiguration } from './payment-provider-registry'

type PaystackEvent = {
  event?: unknown
  data?: Record<string, unknown>
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function asString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null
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
    throw new Error('Paystack returned an invalid JSON response')
  }
}

function errorMessage(payload: unknown, fallback: string) {
  const record = asRecord(payload)
  return asString(record.message) ?? fallback
}

function majorAmountFromMinor(value: number, currency: string) {
  const exponent = currency.toUpperCase() === 'JPY' ? 0 : 2
  return (value / 10 ** exponent).toFixed(exponent)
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
    providerPaymentId: data.reference,
    localPaymentId: typeof metadata.paymentId === 'string' ? metadata.paymentId : null,
    localOrderId: typeof metadata.orderId === 'string' ? metadata.orderId : null,
    status,
    amountMinor,
    amount: typeof data.currency === 'string'
      ? (amountMinor / 10 ** (data.currency.toUpperCase() === 'JPY' ? 0 : 2)).toFixed(data.currency.toUpperCase() === 'JPY' ? 0 : 2)
      : undefined,
    currency: typeof data.currency === 'string' ? data.currency : '',
    paidAt: typeof data.paid_at === 'string' ? new Date(data.paid_at) : null,
    metadata,
    payload: { event: event.event ?? null, data },
    requestId: input.requestId,
  }
}

/** Compatibility adapter while Bachs is rolled out behind PAYMENT_PROVIDER. */
export function createPaystackPaymentProvider(
  options: PaymentProviderConfiguration & { fetch?: typeof fetch },
): PaymentProvider {
  const request = options.fetch ?? fetch

  return {
    id: 'paystack',

    async createCheckout(input) {
      const currency = input.currency.toUpperCase()
      const response = await request(apiUrl(options.apiBaseUrl, '/transaction/initialize'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: input.customerEmail,
          amount: parseMajorAmountToMinor(input.amount, currency),
          currency,
          callback_url: input.returnUrl,
          metadata: {
            ...input.metadata,
            orderId: input.metadata.orderId ?? input.localOrderId,
            paymentId: input.metadata.paymentId ?? input.localPaymentId,
          },
        }),
      })

      const payload = await readJson(response)
      if (!response.ok) throw new Error(errorMessage(payload, `Paystack checkout failed with status ${response.status}`))

      const data = asRecord(asRecord(payload).data)
      const checkoutUrl = asString(data.authorization_url)
      const reference = asString(data.reference)
      if (!checkoutUrl || !reference) throw new Error('Paystack checkout response is missing authorization_url or reference')

      return {
        checkoutUrl,
        providerCheckoutId: reference,
        providerReference: reference,
      }
    },

    verifyWebhook(input) {
      return verifyPaystackSignature(
        input.rawBody,
        input.headers.get('x-paystack-signature'),
        options.webhookSecret,
      )
    },

    parseWebhook(input): NormalizedPaymentWebhook[] {
      const rawEvent = JSON.parse(input.rawBody) as PaystackEvent
      const rawData = asRecord(rawEvent.data)
      const externalEventId = typeof rawData.id === 'string'
        ? rawData.id
        : createHash('sha256').update(input.rawBody).digest('hex')
      const parsed = parsePaystackWebhook({ rawBody: input.rawBody, externalEventId })
      const currency = parsed.currency.toUpperCase()
      const amount = parsed.amount
        ?? majorAmountFromMinor(parsed.amountMinor ?? 0, currency)
      return [{
        provider: 'paystack',
        externalEventId,
        eventType: typeof rawEvent.event === 'string' ? rawEvent.event : 'unknown',
        providerPaymentId: parsed.providerPaymentId ?? parsed.providerReference,
        providerReference: parsed.providerReference ?? null,
        providerCheckoutId: parsed.providerReference ?? null,
        localPaymentId: parsed.localPaymentId ?? null,
        localOrderId: parsed.localOrderId ?? null,
        status: parsed.status,
        amount,
        currency,
        paidAt: parsed.paidAt,
        metadata: parsed.metadata,
        payload: parsed.payload,
      }]
    },

    async refund(input) {
      const response = await request(apiUrl(options.apiBaseUrl, '/refund'), {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transaction: input.providerPaymentId,
          ...(input.amount ? { amount: parseMajorAmountToMinor(input.amount, input.currency ?? 'NGN') } : {}),
          ...(input.reason ? { customer_note: input.reason } : {}),
        }),
      })

      const payload = await readJson(response)
      if (!response.ok) throw new Error(errorMessage(payload, `Paystack refund failed with status ${response.status}`))

      const data = asRecord(asRecord(payload).data)
      const refundId = asString(data.id) ?? asString(data.reference)
      if (!refundId) throw new Error('Paystack refund response is missing a refund reference')
      return { providerRefundId: refundId, status: 'succeeded' as const }
    },
  }
}
