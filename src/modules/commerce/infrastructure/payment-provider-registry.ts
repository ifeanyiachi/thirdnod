import { AppError } from '../../shared/errors'
import type {
  ExternalPaymentProviderId,
  PaymentProvider,
} from '../../shared/payments'

export type PaymentProviderConfiguration = {
  provider: ExternalPaymentProviderId
  apiKey: string
  webhookSecret: string
  apiBaseUrl: string
  webhookToleranceSeconds: number
}

export type PaymentProviderFactory = (
  configuration: PaymentProviderConfiguration,
) => PaymentProvider

export type PaymentProviderEnvironmentInput = {
  PAYMENT_PROVIDER: ExternalPaymentProviderId
  PAYSTACK_SECRET_KEY?: string
  PAYSTACK_WEBHOOK_SECRET?: string
  BACHS_API_KEY?: string
  BACHS_WEBHOOK_SECRET?: string
  BACHS_API_BASE_URL: string
  PAYMENT_WEBHOOK_TOLERANCE_SECONDS: number
}

export type PaymentProviderRegistry = {
  resolve(configuration: PaymentProviderConfiguration): PaymentProvider
}

export function createPaymentProviderConfiguration(
  input: PaymentProviderEnvironmentInput,
): PaymentProviderConfiguration {
  const isBachs = input.PAYMENT_PROVIDER === 'bachs'
  const apiKey = isBachs ? input.BACHS_API_KEY : input.PAYSTACK_SECRET_KEY
  const webhookSecret = isBachs
    ? input.BACHS_WEBHOOK_SECRET
    : input.PAYSTACK_WEBHOOK_SECRET

  if (!apiKey) {
    throw new AppError(
      'DEPENDENCY_FAILURE',
      `Payment provider "${input.PAYMENT_PROVIDER}" is missing its API key`,
    )
  }
  if (!webhookSecret) {
    throw new AppError(
      'DEPENDENCY_FAILURE',
      `Payment provider "${input.PAYMENT_PROVIDER}" is missing its webhook secret`,
    )
  }

  return {
    provider: input.PAYMENT_PROVIDER,
    apiKey,
    webhookSecret,
    apiBaseUrl: isBachs ? input.BACHS_API_BASE_URL : 'https://api.paystack.co',
    webhookToleranceSeconds: input.PAYMENT_WEBHOOK_TOLERANCE_SECONDS,
  }
}

/**
 * Selects exactly the configured provider. A missing registration or a
 * provider implementation that identifies itself incorrectly is a startup
 * configuration error; this registry never falls back to another provider.
 */
export function createPaymentProviderRegistry(
  registrations: Partial<Record<ExternalPaymentProviderId, PaymentProviderFactory>>,
): PaymentProviderRegistry {
  return {
    resolve(configuration) {
      if (!configuration.apiKey.trim()) {
        throw new AppError(
          'DEPENDENCY_FAILURE',
          `Payment provider "${configuration.provider}" is missing its API key`,
        )
      }
      if (!configuration.webhookSecret.trim()) {
        throw new AppError(
          'DEPENDENCY_FAILURE',
          `Payment provider "${configuration.provider}" is missing its webhook secret`,
        )
      }

      const factory = registrations[configuration.provider]
      if (!factory) {
        throw new AppError(
          'DEPENDENCY_FAILURE',
          `Payment provider "${configuration.provider}" is not available`,
        )
      }

      const provider = factory(configuration)
      if (provider.id !== configuration.provider) {
        throw new AppError(
          'DEPENDENCY_FAILURE',
          `Payment provider registration returned "${provider.id}" for "${configuration.provider}"`,
        )
      }
      return provider
    },
  }
}
