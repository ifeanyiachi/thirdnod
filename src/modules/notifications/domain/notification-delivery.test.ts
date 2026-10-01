import { describe, expect, it } from 'vitest'
import {
  decideDeliveryTransition,
  deliveryBackoffMs,
} from './notification-delivery'

const now = new Date('2026-10-01T12:00:00.000Z')

describe('deliveryBackoffMs', () => {
  it('grows exponentially and caps at 15 minutes', () => {
    expect(deliveryBackoffMs(1)).toBe(30_000)
    expect(deliveryBackoffMs(2)).toBe(60_000)
    expect(deliveryBackoffMs(3)).toBe(120_000)
    expect(deliveryBackoffMs(100)).toBe(15 * 60 * 1000)
  })
})

describe('decideDeliveryTransition', () => {
  it('marks a successful delivery as delivered with the provider id', () => {
    const transition = decideDeliveryTransition({
      attempts: 1,
      maxAttempts: 5,
      outcome: { ok: true, providerMessageId: 'msg-1' },
      now,
    })
    expect(transition).toEqual({
      status: 'delivered',
      providerMessageId: 'msg-1',
      lastError: null,
      availableAt: null,
      deliveredAt: now,
      attemptStatus: 'delivered',
    })
  })

  it('retries a failed delivery with backoff while attempts remain', () => {
    const transition = decideDeliveryTransition({
      attempts: 2,
      maxAttempts: 5,
      outcome: { ok: false, error: 'provider timeout' },
      now,
    })
    expect(transition.status).toBe('pending')
    expect(transition.attemptStatus).toBe('failed')
    expect(transition.lastError).toBe('provider timeout')
    expect(transition.availableAt).toEqual(new Date(now.getTime() + 60_000))
    expect(transition.deliveredAt).toBeNull()
  })

  it('dead-letters a failed delivery after the final attempt', () => {
    const transition = decideDeliveryTransition({
      attempts: 5,
      maxAttempts: 5,
      outcome: { ok: false, error: 'still failing' },
      now,
    })
    expect(transition.status).toBe('dead_letter')
    expect(transition.availableAt).toBeNull()
  })
})
