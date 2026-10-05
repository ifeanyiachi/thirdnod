import { describe, expect, it } from 'vitest'
import { hashContributorEmail, normalizeContributorEmail } from './contributor-email-hash'

const KEY = 'a'.repeat(64)

describe('normalizeContributorEmail', () => {
  it('trims and lower-cases', () => {
    expect(normalizeContributorEmail('  Ada.Okafor@Gmail.COM ')).toBe('ada.okafor@gmail.com')
  })
})

describe('hashContributorEmail', () => {
  it('is deterministic for the same address regardless of case and spacing', () => {
    const a = hashContributorEmail('Ada@Example.com', KEY)
    const b = hashContributorEmail('  ada@example.com  ', KEY)
    expect(a).toBe(b)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
  })

  it('differs for different addresses', () => {
    expect(hashContributorEmail('ada@example.com', KEY)).not.toBe(hashContributorEmail('bayo@example.com', KEY))
  })

  it('depends on the key', () => {
    expect(hashContributorEmail('ada@example.com', KEY)).not.toBe(hashContributorEmail('ada@example.com', 'b'.repeat(64)))
  })

  it('returns null for blank input', () => {
    expect(hashContributorEmail(null, KEY)).toBeNull()
    expect(hashContributorEmail(undefined, KEY)).toBeNull()
    expect(hashContributorEmail('   ', KEY)).toBeNull()
  })

  it('throws without a key rather than storing an unkeyed hash', () => {
    expect(() => hashContributorEmail('ada@example.com', '')).toThrow()
  })
})
