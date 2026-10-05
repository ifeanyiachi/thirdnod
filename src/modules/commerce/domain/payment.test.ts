import { describe, expect, it } from 'vitest'
import { assertPaymentAmount, decidePaymentTransition } from './payment'

describe('Commerce payment state machine', () => {
  it('completes a pending payment once', () => {
    expect(decidePaymentTransition('pending', 'succeeded')).toEqual({ kind: 'complete' })
    expect(decidePaymentTransition('completed', 'succeeded')).toEqual({
      kind: 'ignore',
      reason: 'already_completed',
    })
  })

  it('does not move a failed payment back to completed', () => {
    expect(decidePaymentTransition('failed', 'succeeded')).toEqual({
      kind: 'ignore',
      reason: 'already_failed',
    })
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
