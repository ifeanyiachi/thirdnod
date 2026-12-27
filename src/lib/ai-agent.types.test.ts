import { describe, expect, it } from 'vitest'
import { guestAiAllowed, guestAiRateLimit, userAiLimit } from './ai-agent.types'

describe('guestAiAllowed', () => {
  it('allows guests only when the placement is enabled and auth is not required', () => {
    expect(guestAiAllowed({ nodCreation: { enabled: true, requireAuth: false } }, 'nodCreation')).toBe(true)
  })

  it('blocks guests when the admin requires authentication', () => {
    expect(guestAiAllowed({ nodCreation: { enabled: true, requireAuth: true } }, 'nodCreation')).toBe(false)
  })

  it('blocks guests when the placement is disabled', () => {
    expect(guestAiAllowed({ nodCreation: { enabled: false, requireAuth: false } }, 'nodCreation')).toBe(false)
  })

  it('blocks guests when the placement or config is missing', () => {
    expect(guestAiAllowed({ shop: { enabled: true, requireAuth: false } }, 'nodCreation')).toBe(false)
    expect(guestAiAllowed(null, 'nodCreation')).toBe(false)
  })
})

describe('guestAiRateLimit', () => {
  it('maps the admin limit and period to a per-IP window', () => {
    expect(guestAiRateLimit({ guestMessageLimit: 20, guestLimitPeriod: 'hourly' })).toEqual({
      name: 'ai-guest:hourly',
      limit: 20,
      windowMs: 3_600_000,
    })
    expect(guestAiRateLimit({ guestMessageLimit: 50, guestLimitPeriod: 'daily' })?.windowMs).toBe(86_400_000)
  })

  it('falls back to 20 a day when the limit or period is unset or unknown', () => {
    const fallback = { name: 'ai-guest:daily', limit: 20, windowMs: 86_400_000 }
    expect(guestAiRateLimit({ guestMessageLimit: null, guestLimitPeriod: 'hourly' })).toEqual(fallback)
    expect(guestAiRateLimit({ guestMessageLimit: 20, guestLimitPeriod: null })).toEqual(fallback)
    expect(guestAiRateLimit({ guestMessageLimit: 500, guestLimitPeriod: 'weekly' })).toEqual(fallback)
  })
})

describe('userAiLimit', () => {
  const set = { userMessageLimit: 200, userLimitPeriod: 'monthly', userLimitExpiresAt: null }

  it("uses the admin's limit, and 50 a day without a complete or current one", () => {
    expect(userAiLimit(set)).toEqual({ limit: 200, period: 'monthly' })
    expect(userAiLimit({ ...set, userLimitExpiresAt: new Date(Date.now() + 60_000) })).toEqual({ limit: 200, period: 'monthly' })
    for (const change of [{ userMessageLimit: null }, { userLimitPeriod: null }, { userLimitExpiresAt: new Date(0) }]) {
      expect(userAiLimit({ ...set, ...change })).toEqual({ limit: 50, period: 'daily' })
    }
  })
})
