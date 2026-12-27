import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { createBachsPaymentProvider, verifyBachsSignature } from './bachs-provider'

const configuration = {
  provider: 'bachs' as const,
  apiKey: 'sk_sandbox_test',
  webhookSecret: 'webhook-secret',
  apiBaseUrl: 'https://sandbox-api.bachs.io',
  webhookToleranceSeconds: 300,
}

function sign(body: string, timestamp: number, secret = configuration.webhookSecret) {
  return createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
}

describe('Bachs payment provider', () => {
  it('creates an ad-hoc checkout with local metadata and idempotency', async () => {
    let request: { url: string; init?: RequestInit } | undefined
    const provider = createBachsPaymentProvider({
      ...configuration,
      fetch: async (url, init) => {
        request = { url: String(url), init }
        return new Response(JSON.stringify({
          checkout_id: 'chk_123',
          checkout_url: 'https://checkout.bachs.io/c/test',
        }), { status: 201 })
      },
    })

    await expect(provider.createCheckout({
      localPaymentId: 'payment-1',
      localOrderId: 'order-1',
      amount: '1250.00',
      currency: 'NGN',
      customerEmail: 'buyer@example.com',
      returnUrl: 'https://thirdnod.test/order/order-1',
      cancelUrl: 'https://thirdnod.test/cart',
      metadata: { purpose: 'shop_order' },
      expiresInMinutes: 30,
    })).resolves.toEqual({
      checkoutUrl: 'https://checkout.bachs.io/c/test',
      providerCheckoutId: 'chk_123',
      providerReference: null,
    })

    expect(request?.url).toBe('https://sandbox-api.bachs.io/v1/checkout-sessions')
    expect(request?.init?.headers).toMatchObject({
      Authorization: 'Bearer sk_sandbox_test',
      'Idempotency-Key': 'payment-1',
    })
    expect(JSON.parse(String(request?.init?.body))).toMatchObject({
      pricing: { currency: 'NGN', amount: '1250.00' },
      reference: 'payment-1',
      expires_in_minutes: 30,
      metadata: { orderId: 'order-1', paymentId: 'payment-1', purpose: 'shop_order' },
    })
  })

  it('surfaces the reason Bachs gives for a rejected checkout', async () => {
    const provider = createBachsPaymentProvider({
      ...configuration,
      fetch: async () => new Response(JSON.stringify({
        detail: 'success_url must be a publicly accessible URL (localhost is not allowed)',
        error_code: 'VALIDATION_ERROR',
      }), { status: 400 }),
    })

    await expect(provider.createCheckout({
      localPaymentId: 'payment-1',
      localOrderId: 'order-1',
      amount: '1250.00',
      currency: 'NGN',
      customerEmail: 'buyer@example.com',
      returnUrl: 'http://localhost:3100/order/order-1',
      cancelUrl: 'http://localhost:3100/cart',
      metadata: {},
      expiresInMinutes: 30,
    })).rejects.toThrow('success_url must be a publicly accessible URL')
  })

  it('verifies V2 signatures, including a rotated secondary signature', () => {
    const body = JSON.stringify({ id: 'evt_1' })
    const timestamp = 1_760_000_000
    const current = sign(body, timestamp)
    const rotated = sign(body, timestamp, 'old-secret')
    const headers = new Headers({
      'X-Bachs-Signature-V2': `t=${timestamp},v1=${rotated},v1=${current}`,
      'X-Bachs-Timestamp': String(timestamp),
    })

    expect(verifyBachsSignature({
      rawBody: body,
      headers,
      secret: configuration.webhookSecret,
      toleranceSeconds: 300,
      now: () => timestamp,
    })).toBe(true)
  })

  it('rejects stale signatures and supports the legacy signature header', () => {
    const body = '{}'
    const timestamp = 1_760_000_000
    const headers = new Headers({
      'X-Bachs-Signature': sign(body, timestamp),
      'X-Bachs-Timestamp': String(timestamp),
    })

    expect(verifyBachsSignature({
      rawBody: body,
      headers,
      secret: configuration.webhookSecret,
      toleranceSeconds: 300,
      now: () => timestamp + 301,
    })).toBe(false)

    expect(verifyBachsSignature({
      rawBody: body,
      headers,
      secret: configuration.webhookSecret,
      toleranceSeconds: 300,
      now: () => timestamp,
    })).toBe(true)
  })

  it('normalizes payment events and resolves local IDs from metadata', () => {
    const provider = createBachsPaymentProvider({ ...configuration })
    const event = JSON.stringify({
      id: 'evt_123',
      type: 'collection.succeeded',
      created_at: '2026-10-02T10:00:00.000Z',
      data: {
        charge_id: 'ch_123',
        checkout_id: 'chk_123',
        amount: '1250.00',
        currency: 'NGN',
        metadata: { paymentId: 'payment-1', orderId: 'order-1', purpose: 'shop_order' },
      },
    })

    expect(provider.parseWebhook({ rawBody: event })).toEqual([expect.objectContaining({
      provider: 'bachs',
      externalEventId: 'evt_123',
      providerPaymentId: 'ch_123',
      providerCheckoutId: 'chk_123',
      localPaymentId: 'payment-1',
      localOrderId: 'order-1',
      status: 'succeeded',
      amount: '1250.00',
      currency: 'NGN',
    })])
  })

  it('does not turn underpayment or expiry into success', () => {
    const provider = createBachsPaymentProvider({ ...configuration })
    const underpaid = provider.parseWebhook({
      rawBody: JSON.stringify({ id: 'evt_underpaid', type: 'collection.underpaid', data: { amount: '1.00', currency: 'NGN' } }),
    })[0]
    const expired = provider.parseWebhook({
      rawBody: JSON.stringify({ id: 'evt_expired', type: 'checkout.expired', data: { checkout_id: 'chk_1' } }),
    })[0]

    expect(underpaid.status).toBe('underpaid')
    expect(expired.status).toBe('incomplete')
  })

  it('counts a paid checkout and an overpayment as paid in full', () => {
    const provider = createBachsPaymentProvider({ ...configuration })
    const parse = (type: string, data: object) => provider.parseWebhook({ rawBody: JSON.stringify({ id: 'evt_1', type, data }) })[0]

    const paid = { checkout_id: 'chk_1', payment_status: 'paid', amount: '19.00', currency: 'USD', charge: { id: 'ch_1' } }
    expect(parse('checkout.completed', paid)).toMatchObject({ status: 'succeeded', providerPaymentId: 'ch_1', amount: '19.00' })
    expect(parse('checkout.completed', { ...paid, payment_status: 'no_payment_required', charge: null }).status).toBe('incomplete')

    const over = { charge_id: 'ch_1', status: 'OVERPAID', amount: '25.00', expected_amount: '19.00', currency: 'USD' }
    expect(parse('collection.succeeded', over)).toMatchObject({ status: 'succeeded', amount: '19.00' })
  })

  it('creates asynchronous refunds with a stable idempotency key', async () => {
    let request: { url: string; init?: RequestInit } | undefined
    const provider = createBachsPaymentProvider({
      ...configuration,
      fetch: async (url, init) => {
        request = { url: String(url), init }
        return new Response(JSON.stringify({ refund_id: 'rfnd_1', status: 'processing' }), { status: 201 })
      },
    })

    await expect(provider.refund({
      providerPaymentId: 'ch_123',
      amount: '1250.00',
      reason: 'Customer requested cancellation',
      idempotencyKey: 'refund:payment-1:0',
    })).resolves.toEqual({ providerRefundId: 'rfnd_1', status: 'pending' })
    expect(request?.url).toBe('https://sandbox-api.bachs.io/v1/refunds')
    expect(request?.init?.headers).toMatchObject({
      Authorization: 'Bearer sk_sandbox_test',
      'Idempotency-Key': 'refund:payment-1:0',
    })
  })
})
