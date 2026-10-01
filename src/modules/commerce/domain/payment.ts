export type PaymentLifecycleStatus = 'pending' | 'completed' | 'failed'

export type PaymentWebhookStatus = 'succeeded' | 'failed'

export type PaymentTransition =
  | { kind: 'complete' }
  | { kind: 'fail' }
  | { kind: 'ignore'; reason: 'already_completed' | 'already_failed' }

/**
 * Provider statuses are translated here so the Commerce application never
 * needs to know how Paystack (or a future provider) names its states.
 */
export function decidePaymentTransition(
  current: PaymentLifecycleStatus,
  webhook: PaymentWebhookStatus,
): PaymentTransition {
  if (current === 'completed') return { kind: 'ignore', reason: 'already_completed' }
  if (current === 'failed') return { kind: 'ignore', reason: 'already_failed' }
  return webhook === 'succeeded' ? { kind: 'complete' } : { kind: 'fail' }
}

export function assertPaymentAmount(input: {
  expectedAmount: string
  expectedCurrency: string
  receivedAmountMinor: number
  receivedCurrency: string
}) {
  const receivedAmount = (input.receivedAmountMinor / 100).toFixed(2)
  if (
    input.expectedAmount !== receivedAmount ||
    input.expectedCurrency.toUpperCase() !== input.receivedCurrency.toUpperCase()
  ) {
    throw new Error(
      `Payment amount mismatch: expected ${input.expectedAmount} ${input.expectedCurrency}, got ${receivedAmount} ${input.receivedCurrency}`,
    )
  }
}
