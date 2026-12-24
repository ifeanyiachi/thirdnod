import { expect, it, vi } from 'vitest'

const { createCheckout } = vi.hoisted(() => ({ createCheckout: vi.fn() }))
vi.mock('./db', () => ({
  db: {
    select: () => ({
      from: () => ({ where: () => ({ limit: async () => [{ id: 'p1', orderId: 'o1', provider: 'bachs', status: 'pending', providerResponse: null }] }) }),
    }),
  },
}))
vi.mock('./env', () => ({ env: { PAYMENT_PROVIDER: 'bachs' } }))
vi.mock('@/modules/commerce/infrastructure/payment-provider-registry', () => ({
  createPaymentProviderConfiguration: () => ({}),
  createPaymentProviderRegistry: () => ({ resolve: () => ({ id: 'bachs', createCheckout }) }),
}))

import { initializePaymentCheckout } from './payment-provider'

it("keeps the provider's own error away from the customer, but logs it", async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const raw = new Error('Invalid API key')
  createCheckout.mockRejectedValue(raw)
  await expect(
    initializePaymentCheckout({
      paymentId: 'p1', orderId: 'o1', amount: '100.00', currency: 'NGN', customerEmail: 'a@example.com',
      returnUrl: 'https://x.test', cancelUrl: 'https://x.test', metadata: {},
    }),
  ).rejects.toThrow("We couldn't start your payment")
  expect(log).toHaveBeenCalledWith(expect.stringContaining('o1'), raw)
  log.mockRestore()
})
