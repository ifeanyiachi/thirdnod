import { describe, expect, it, vi } from 'vitest'
import { createCommerceApplication } from './commerce-application'

describe('Commerce application', () => {
  it('delegates webhook handling and reconciliation to the boundary', async () => {
    const repository = {
      applyPaymentWebhook: vi.fn(async () => ({
        duplicate: false,
        applied: true,
        paymentId: 'payment-1',
        orderId: 'order-1',
        transition: 'completed' as const,
      })),
      reconcilePayments: vi.fn(async () => ({ checkedAt: new Date(), mismatches: [] })),
      recoverCompletedPayment: vi.fn(async () => ({ queued: true })),
      fulfillCompletedPayment: vi.fn(async () => undefined),
    }
    const application = createCommerceApplication({ repository })
    const input = { provider: 'paystack' as const, externalEventId: 'event-1', eventType: 'charge.success', providerReference: 'ref', status: 'succeeded' as const, amountMinor: 100, currency: 'NGN', paidAt: null, metadata: {}, payload: {} }

    await expect(application.handlePaymentWebhook(input)).resolves.toMatchObject({ paymentId: 'payment-1' })
    await application.reconcilePayments()
    await application.recoverCompletedPayment('payment-1')
    await application.fulfillCompletedPayment('payment-1')
    expect(repository.applyPaymentWebhook).toHaveBeenCalledWith(input)
    expect(repository.reconcilePayments).toHaveBeenCalled()
    expect(repository.recoverCompletedPayment).toHaveBeenCalledWith('payment-1')
    expect(repository.fulfillCompletedPayment).toHaveBeenCalledWith('payment-1')
  })
})
