import { beforeEach, describe, expect, it, vi } from 'vitest'

const { mockTransaction } = vi.hoisted(() => ({ mockTransaction: vi.fn() }))

vi.mock('./db', () => ({ db: { transaction: mockTransaction } }))
vi.mock('./services/reclaim-store-credit', () => ({ restoreStoreCredit: vi.fn() }))

import { payments } from './db/schema'
import { applyPaymentRefundWebhook } from './payment-refund-webhook'

const webhook = {
  provider: 'bachs' as const,
  externalEventId: 'evt_1',
  eventType: 'refund.paid',
  providerRefundId: 'rfnd_1',
  providerPaymentId: 'ch_1',
  status: 'succeeded' as const,
  amount: '1000.00',
  currency: 'NGN',
  payload: {},
}

/** Runs the webhook against one pending refund and returns what was written to the payment. */
async function applyTo(refund: Record<string, unknown>) {
  const pending = { status: 'pending', providerRefundId: 'rfnd_1', requestedAmount: '1000.00', ...refund }
  const select: Record<string, unknown> = {}
  for (const step of ['from', 'where', 'for']) select[step] = () => select
  select.limit = async () => [{
    id: 'payment-1',
    orderId: 'order-1',
    status: 'completed',
    amount: '1000.00',
    currencyCode: 'NGN',
    refundAmount: null,
    providerResponse: { refund: pending, refunds: [pending] },
  }]

  let written: Record<string, unknown> = {}
  mockTransaction.mockImplementation((run: (tx: unknown) => unknown) => run({
    select: () => select,
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => {
        if (table === payments) written = values
        return { where: async () => undefined }
      },
    }),
  }))

  await applyPaymentRefundWebhook(webhook)
  return written
}

describe('applyPaymentRefundWebhook', () => {
  beforeEach(() => vi.clearAllMocks())

  it('saves the reason given when a pending refund was requested', async () => {
    expect(await applyTo({ reason: 'QA refund test' })).toMatchObject({
      status: 'refunded',
      refundAmount: '1000.00',
      refundReason: 'QA refund test',
    })
  })

  it('leaves the saved reason alone when the refund has none', async () => {
    const written = await applyTo({})
    expect(written.status).toBe('refunded')
    expect(written.refundReason).toBeUndefined()
  })
})
