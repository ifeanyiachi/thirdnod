import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { weekdayFromHeaders } from './visitor-day'

const dayIn = (zone?: string) => weekdayFromHeaders(new Headers(zone === undefined ? {} : { 'x-vercel-ip-timezone': zone }))

describe('weekdayFromHeaders', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Monday 02:00 in Lagos, still Sunday evening in Los Angeles.
    vi.setSystemTime(new Date('2026-12-28T01:00:00Z'))
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it("uses the visitor's time zone", () => {
    expect(dayIn('America/Los_Angeles')).toBe('Sunday')
    expect(dayIn('Asia/Tokyo')).toBe('Monday')
  })

  it('falls back to Lagos without a usable time zone', () => {
    expect(dayIn()).toBe('Monday')
    expect(dayIn('')).toBe('Monday')
    expect(dayIn('Not/AZone')).toBe('Monday')
  })
})
