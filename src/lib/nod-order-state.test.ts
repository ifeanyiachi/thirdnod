import { describe, expect, it } from 'vitest'
import { nodOrderState } from './nod-order-state'

describe('nodOrderState', () => {
  it('waits while the payment is unconfirmed', () => {
    expect(nodOrderState({ status: 'pending', paymentStatus: 'pending', published: false })).toBe('confirming')
  })
  it('says sent only once the paid nod is actually out', () => {
    expect(nodOrderState({ status: 'confirmed', paymentStatus: 'completed', published: false })).toBe('confirming')
    expect(nodOrderState({ status: 'confirmed', paymentStatus: 'completed', published: true })).toBe('sent')
  })
  it('never says sent for an unpaid order, even if the nod went out another way', () => {
    expect(nodOrderState({ status: 'pending', paymentStatus: 'pending', published: true })).toBe('confirming')
  })
  it('reports a failed or expired payment', () => {
    expect(nodOrderState({ status: 'pending', paymentStatus: 'failed', published: false })).toBe('failed')
    expect(nodOrderState({ status: 'cancelled', paymentStatus: 'pending', published: false })).toBe('failed')
  })
})
