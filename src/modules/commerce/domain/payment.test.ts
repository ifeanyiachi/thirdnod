import { describe, expect, it } from 'vitest'
import { assertPaymentAmount, decidePaymentTransition } from './payment'

describe('Commerce payment state machine', () => {
  it('completes a pending payment once', () => {
    expect(decidePaymentTransition('pending', 'succeeded', false)).toEqual({ kind: 'complete' })
    for (const paid of ['completed', 'refunded', 'partially_refunded'] as const) {
      expect(decidePaymentTransition(paid, 'succeeded', false)).toEqual({ kind: 'ignore', reason: 'already_completed' })
      expect(decidePaymentTransition(paid, 'succeeded', true)).toEqual({ kind: 'ignore', reason: 'already_completed' })
    }
  })

  it('waits after a failed attempt, because another card can still work', () => {
    expect(decidePaymentTransition('pending', 'failed', false)).toEqual({ kind: 'hold', reason: 'attempt_failed' })
    expect(decidePaymentTransition('failed', 'succeeded', false)).toEqual({ kind: 'complete' })
  })

  it('sends money back when the order was already cancelled', () => {
    expect(decidePaymentTransition('failed', 'succeeded', true)).toEqual({ kind: 'late' })
    expect(decidePaymentTransition('pending', 'succeeded', true)).toEqual({ kind: 'late' })
  })

  it('rejects a provider amount or currency mismatch', () => {
    expect(() => assertPaymentAmount({
      expectedAmount: '100.00',
      expectedCurrency: 'NGN',
      receivedAmountMinor: 9999,
      receivedCurrency: 'NGN',
    })).toThrow('Payment amount mismatch')
  })
})
