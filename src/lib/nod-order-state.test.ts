import { describe, expect, it } from 'vitest'
import { nodEmailState, nodOrderState } from './nod-order-state'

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

describe('nodEmailState', () => {
  const publishedAt = new Date('2026-12-24T12:00:00Z')
  const after = (seconds: number) => new Date(publishedAt.getTime() + seconds * 1000)
  it('follows the recorded result', () => {
    expect(nodEmailState('sent', publishedAt, after(1))).toBe('sent')
    expect(nodEmailState('failed', publishedAt, after(1))).toBe('failed')
  })
  it('waits a minute for a result, then counts the email as not sent', () => {
    expect(nodEmailState(undefined, publishedAt, after(5))).toBe('sending')
    expect(nodEmailState(undefined, publishedAt, after(61))).toBe('failed')
  })
})
