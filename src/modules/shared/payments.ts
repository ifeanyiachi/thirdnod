export type ExternalPaymentProviderId = 'paystack' | 'bachs'

export type PaymentProviderId = ExternalPaymentProviderId | 'store_credit'

export type NormalizedPaymentStatus =
  | 'succeeded'
  | 'failed'
  | 'underpaid'
  | 'overpaid'
  | 'incomplete'

export type NormalizedPaymentWebhook = {
  provider: ExternalPaymentProviderId
  externalEventId: string
  eventType: string
  providerPaymentId: string
  providerReference: string | null
  providerCheckoutId: string | null
  localPaymentId: string | null
  localOrderId: string | null
  status: NormalizedPaymentStatus
  amount: string
  currency: string
  paidAt: Date | null
  metadata: Record<string, unknown>
  payload: Record<string, unknown>
}

export type NormalizedPaymentRefundWebhook = {
  provider: ExternalPaymentProviderId
  externalEventId: string
  eventType: string
  providerRefundId: string
  providerPaymentId: string | null
  status: 'pending' | 'succeeded' | 'failed'
  amount: string | null
  currency: string | null
  payload: Record<string, unknown>
}

export type PaymentProvider = {
  id: ExternalPaymentProviderId

  createCheckout(input: {
    localPaymentId: string
    localOrderId: string
    amount: string
    currency: string
    customerEmail: string
    returnUrl: string
    cancelUrl: string
    metadata: Record<string, string>
    /** The checkout stops taking payment after this. */
    expiresInMinutes: number
  }): Promise<{
    checkoutUrl: string
    providerCheckoutId: string
    providerReference: string | null
  }>

  verifyWebhook(input: {
    rawBody: string
    headers: Headers
  }): boolean

  parseWebhook(input: {
    rawBody: string
  }): NormalizedPaymentWebhook[]

  parseRefundWebhook?(input: {
    rawBody: string
  }): NormalizedPaymentRefundWebhook[]

  refund(input: {
    providerPaymentId: string
    amount: string | null
    currency?: string
    reason: string
    /** The same for a repeat of one refund, different for another refund of the same amount. */
    idempotencyKey: string
  }): Promise<{
    providerRefundId: string
    status: 'pending' | 'succeeded'
  }>
}
