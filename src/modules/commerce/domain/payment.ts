import type { NormalizedPaymentStatus } from '../../shared/payments'

export type PaymentLifecycleStatus = 'pending' | 'completed' | 'failed'

export type PaymentWebhookStatus = NormalizedPaymentStatus

export type PaymentTransition =
  | { kind: 'complete' }
  | { kind: 'fail' }
  | { kind: 'hold'; reason: 'underpaid' | 'overpaid' | 'incomplete' }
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
  if (webhook === 'succeeded') return { kind: 'complete' }
  if (webhook === 'failed') return { kind: 'fail' }
  return { kind: 'hold', reason: webhook }
}

const ZERO_DECIMAL_CURRENCIES = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF'])

export function currencyExponent(currency: string) {
  return ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase()) ? 0 : 2
}

function normalizeMajorAmount(amount: string, currency: string) {
  const trimmed = amount.trim()
  if (!/^\d+(?:\.\d+)?$/.test(trimmed)) throw new Error('Invalid payment amount')

  const exponent = currencyExponent(currency)
  const [whole, fraction = ''] = trimmed.split('.')
  if (fraction.length > exponent && /[^0]/.test(fraction.slice(exponent))) {
    throw new Error(`Payment amount has too many decimal places for ${currency.toUpperCase()}`)
  }

  return `${BigInt(whole)}.${(fraction + '0'.repeat(exponent)).slice(0, exponent) || '00'}`
}

export function parseMajorAmountToMinor(amount: string, currency: string) {
  const normalized = normalizeMajorAmount(amount, currency)
  const exponent = currencyExponent(currency)
  const [whole, fraction = ''] = normalized.split('.')
  const minor = BigInt(whole) * BigInt(10 ** exponent) + BigInt(fraction || '0')
  if (minor > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Payment amount is too large')
  return Number(minor)
}

export function assertPaymentAmountMajor(input: {
  expectedAmount: string
  expectedCurrency: string
  receivedAmount: string
  receivedCurrency: string
}) {
  if (input.expectedCurrency.toUpperCase() !== input.receivedCurrency.toUpperCase()) {
    throw new Error(
      `Payment amount mismatch: expected ${input.expectedAmount} ${input.expectedCurrency}, got ${input.receivedAmount} ${input.receivedCurrency}`,
    )
  }

  const expected = normalizeMajorAmount(input.expectedAmount, input.expectedCurrency)
  const received = normalizeMajorAmount(input.receivedAmount, input.receivedCurrency)
  if (expected !== received) {
    throw new Error(
      `Payment amount mismatch: expected ${input.expectedAmount} ${input.expectedCurrency}, got ${input.receivedAmount} ${input.receivedCurrency}`,
    )
  }
}

export function assertPaymentAmount(input: {
  expectedAmount: string
  expectedCurrency: string
  receivedAmountMinor: number
  receivedCurrency: string
}) {
  const exponent = currencyExponent(input.receivedCurrency)
  const divisor = 10 ** exponent
  const receivedAmount = (input.receivedAmountMinor / divisor).toFixed(exponent)
  assertPaymentAmountMajor({
    expectedAmount: input.expectedAmount,
    expectedCurrency: input.expectedCurrency,
    receivedAmount,
    receivedCurrency: input.receivedCurrency,
  })
}
