import { describe, expect, it } from 'vitest'
import { readPhone } from './phone'

describe('readPhone', () => {
  it('reads a Nigerian number with or without its first 0, however it is spaced', () => {
    for (const typed of ['+234 08031234567', '+234 803 123 4567', '+2348031234567', '+234 0803-123-4567', '+234 +2348031234567']) {
      expect(readPhone(typed)).toBe('+2348031234567')
    }
  })
  it('reads numbers from other countries', () => {
    expect(readPhone('+44 7911 123456')).toBe('+447911123456')
  })
  it('is null for one that is missing, too short or too long', () => {
    for (const typed of ['', '+234', '+234 ', '+234 803 123', '+234 080312345678', '08031234567', '+44 123', '+44 1234567890123456', '+234 call me']) {
      expect(readPhone(typed)).toBeNull()
    }
  })
})
