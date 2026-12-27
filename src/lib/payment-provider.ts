import { and, eq } from 'drizzle-orm'
import { db } from './db'
import { payments } from './db/schema'
import { CHECKOUT_MINUTES } from './order-hold'
import type { ExternalPaymentProviderId, PaymentProvider } from '@/modules/shared/payments'
import { createBachsPaymentProvider } from '@/modules/commerce/infrastructure/bachs-provider'
import { createPaystackPaymentProvider } from '@/modules/commerce/infrastructure/paystack-provider'
import {
  createPaymentProviderConfiguration,
  createPaymentProviderRegistry,
} from '@/modules/commerce/infrastructure/payment-provider-registry'

export type PaymentCheckoutMetadata = Record<string, string>

export type InitializePaymentCheckoutInput = {
  paymentId: string
  orderId: string
  amount: string
  currency: string
  customerEmail: string
  returnUrl: string
  cancelUrl: string
  metadata: PaymentCheckoutMetadata
  /** Kept with the payment here and never sent to the provider. */
  privateMetadata?: PaymentCheckoutMetadata
}

export type InitializedPaymentCheckout = {
  checkoutUrl: string
  providerCheckoutId: string
  providerReference: string | null
}

export async function getPaymentProvider(providerId?: ExternalPaymentProviderId): Promise<PaymentProvider> {
  const { env } = await import('./env')
  const provider = providerId ?? env.PAYMENT_PROVIDER
  const configuration = createPaymentProviderConfiguration({
    PAYMENT_PROVIDER: provider,
    PAYSTACK_SECRET_KEY: env.PAYSTACK_SECRET_KEY,
    PAYSTACK_WEBHOOK_SECRET: env.PAYSTACK_WEBHOOK_SECRET,
    BACHS_API_KEY: env.BACHS_API_KEY,
    BACHS_WEBHOOK_SECRET: env.BACHS_WEBHOOK_SECRET,
    BACHS_API_BASE_URL: env.BACHS_API_BASE_URL,
    PAYMENT_WEBHOOK_TOLERANCE_SECONDS: env.PAYMENT_WEBHOOK_TOLERANCE_SECONDS,
  })

  return createPaymentProviderRegistry({
    bachs: (selected) => createBachsPaymentProvider(selected),
    paystack: (selected) => createPaystackPaymentProvider(selected),
  }).resolve(configuration)
}

export async function getConfiguredPaymentProvider() {
  return getPaymentProvider()
}

function readStoredCheckout(value: unknown): InitializedPaymentCheckout | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const record = value as Record<string, unknown>
  const checkoutUrl = typeof record.checkoutUrl === 'string' ? record.checkoutUrl : null
  const providerCheckoutId = typeof record.providerCheckoutId === 'string' ? record.providerCheckoutId : null
  if (!checkoutUrl || !providerCheckoutId) return null
  return {
    checkoutUrl,
    providerCheckoutId,
    providerReference: typeof record.providerReference === 'string' ? record.providerReference : null,
  }
}

/** Opens the provider's checkout. Its errors are for us, not the customer: logged, and replaced with a plain one. */
async function startProviderCheckout(expectedProvider: string, input: InitializePaymentCheckoutInput) {
  try {
    const provider = await getConfiguredPaymentProvider()
    if (expectedProvider !== provider.id) {
      throw new Error(`Payment provider mismatch: expected ${provider.id}, found ${expectedProvider}`)
    }
    const checkout = await provider.createCheckout({
      localPaymentId: input.paymentId,
      localOrderId: input.orderId,
      amount: input.amount,
      currency: input.currency,
      customerEmail: input.customerEmail,
      returnUrl: input.returnUrl,
      cancelUrl: input.cancelUrl,
      expiresInMinutes: CHECKOUT_MINUTES,
      metadata: {
        ...input.metadata,
        orderId: input.orderId,
        paymentId: input.paymentId,
      },
    })
    return { provider, checkout }
  } catch (error) {
    console.error(`[payment] Starting checkout for order ${input.orderId} failed:`, error)
    throw new Error("We couldn't start your payment. Please try again in a moment.", { cause: error })
  }
}

/**
 * Initializes a previously-created local payment and stores the provider
 * references before the caller redirects the customer.
 */
export async function initializePaymentCheckout(
  input: InitializePaymentCheckoutInput,
): Promise<InitializedPaymentCheckout> {
  const [payment] = await db
    .select({
      id: payments.id,
      orderId: payments.orderId,
      provider: payments.provider,
      status: payments.status,
      providerResponse: payments.providerResponse,
    })
    .from(payments)
    .where(and(eq(payments.id, input.paymentId), eq(payments.orderId, input.orderId)))
    .limit(1)

  if (!payment) throw new Error('Payment not found')
  if (payment.status !== 'pending') throw new Error('Payment is no longer awaiting checkout')

  const storedCheckout = readStoredCheckout(payment.providerResponse)
  if (storedCheckout) return storedCheckout

  const { provider, checkout } = await startProviderCheckout(payment.provider, input)

  const providerResponse = {
    provider: provider.id,
    checkoutUrl: checkout.checkoutUrl,
    providerCheckoutId: checkout.providerCheckoutId,
    providerReference: checkout.providerReference,
    metadata: {
      ...input.metadata,
      ...input.privateMetadata,
      orderId: input.orderId,
      paymentId: input.paymentId,
    },
  }

  await db
    .update(payments)
    .set({
      externalPaymentId: checkout.providerReference ?? checkout.providerCheckoutId,
      providerResponse,
      updatedAt: new Date(),
    })
    .where(and(eq(payments.id, input.paymentId), eq(payments.status, 'pending')))

  return checkout
}

export function configuredPaymentProviderId(): ExternalPaymentProviderId {
  return process.env.PAYMENT_PROVIDER === 'paystack' ? 'paystack' : 'bachs'
}
