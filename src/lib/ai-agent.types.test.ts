import { describe, expect, it } from 'vitest'
import { guestAiAllowed, guestAiRateLimit } from './ai-agent.types'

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

  it('is unlimited when the limit or period is unset or unknown', () => {
    expect(guestAiRateLimit({ guestMessageLimit: null, guestLimitPeriod: 'hourly' })).toBeNull()
    expect(guestAiRateLimit({ guestMessageLimit: 20, guestLimitPeriod: null })).toBeNull()
    expect(guestAiRateLimit({ guestMessageLimit: 20, guestLimitPeriod: 'weekly' })).toBeNull()
  })
})
