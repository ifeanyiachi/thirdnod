import { describe, expect, it } from 'vitest'
import type { PaymentProvider } from '../../shared/payments'
import {
  createPaymentProviderConfiguration,
  createPaymentProviderRegistry,
  type PaymentProviderConfiguration,
} from './payment-provider-registry'

const configuration: PaymentProviderConfiguration = {
  provider: 'bachs',
  apiKey: 'sk_sandbox_test',
  webhookSecret: 'webhook-secret',
  apiBaseUrl: 'https://sandbox-api.bachs.io',
  webhookToleranceSeconds: 300,
}

function provider(id: PaymentProvider['id']): PaymentProvider {
  return {
    id,
    async createCheckout() {
      return {
        checkoutUrl: 'https://checkout.example.test/session',
        providerCheckoutId: 'checkout-1',
        providerReference: null,
      }
    },
    verifyWebhook() {
      return true
    },
    parseWebhook() {
      return []
    },
    async refund() {
      return { providerRefundId: 'refund-1', status: 'pending' }
    },
  }
}

describe('payment provider registry', () => {
  it('maps selected provider environment variables to neutral configuration', () => {
    expect(createPaymentProviderConfiguration({
      PAYMENT_PROVIDER: 'bachs',
      BACHS_API_KEY: 'sk_sandbox_test',
      BACHS_WEBHOOK_SECRET: 'webhook-secret',
      BACHS_API_BASE_URL: 'https://sandbox-api.bachs.io',
      PAYMENT_WEBHOOK_TOLERANCE_SECONDS: 300,
    })).toEqual(configuration)
  })

  it('fails configuration when selected provider credentials are missing', () => {
    expect(() => createPaymentProviderConfiguration({
      PAYMENT_PROVIDER: 'bachs',
      BACHS_API_BASE_URL: 'https://sandbox-api.bachs.io',
      PAYMENT_WEBHOOK_TOLERANCE_SECONDS: 300,
    })).toThrow('Payment provider "bachs" is missing its API key')
  })

  it('resolves the explicitly selected provider', () => {
    const bachs = provider('bachs')
    const registry = createPaymentProviderRegistry({
      bachs: () => bachs,
    })

    expect(registry.resolve(configuration)).toBe(bachs)
  })

  it('fails when the selected provider is not registered', () => {
    const registry = createPaymentProviderRegistry({})

    expect(() => registry.resolve(configuration)).toThrow(
      'Payment provider "bachs" is not available',
    )
  })

  it('fails when the selected provider is missing a required secret', () => {
    const registry = createPaymentProviderRegistry({
      bachs: () => provider('bachs'),
    })

    expect(() => registry.resolve({ ...configuration, apiKey: ' ' })).toThrow(
      'Payment provider "bachs" is missing its API key',
    )
  })

  it('fails when a registration returns a different provider', () => {
    const registry = createPaymentProviderRegistry({
      bachs: () => provider('paystack'),
    })

    expect(() => registry.resolve(configuration)).toThrow(
      'returned "paystack" for "bachs"',
    )
  })
})
