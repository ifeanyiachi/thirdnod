import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { parsePaystackWebhook, verifyPaystackSignature } from './paystack-provider'

describe('Paystack Commerce adapter', () => {
  const body = JSON.stringify({
    event: 'charge.success',
    data: {
      id: 42,
      reference: 'tn-ref-42',
      amount: 12500,
      currency: 'NGN',
      status: 'success',
      paid_at: '2026-10-01T10:00:00.000Z',
      metadata: { orderId: 'order-1', claimPasswordHash: 'hash' },
    },
  })

  it('verifies and normalizes a provider webhook', () => {
    const signature = createHmac('sha512', 'secret').update(body).digest('hex')
    expect(verifyPaystackSignature(body, signature, 'secret')).toBe(true)
    expect(parsePaystackWebhook({ rawBody: body, externalEventId: '42' })).toMatchObject({
      provider: 'paystack',
      providerReference: 'tn-ref-42',
      status: 'succeeded',
      amountMinor: 12500,
      currency: 'NGN',
      metadata: { orderId: 'order-1' },
    })
  })

  it('rejects a bad signature', () => {
    expect(verifyPaystackSignature(body, 'bad', 'secret')).toBe(false)
  })
})
