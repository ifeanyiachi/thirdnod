import { describe, expect, it, vi } from 'vitest'

vi.mock('./env', () => ({ env: { BETTER_AUTH_SECRET: 'x'.repeat(32), APP_URL: 'https://thirdnod.example' } }))

import { isRecipientKey, recipientKey, recipientLink } from './recipient-link'

describe('recipient link', () => {
  it('carries a key that only opens its own card', () => {
    const key = new URL(recipientLink({ id: 'a', recipientCode: null })).searchParams.get('for')!
    expect(isRecipientKey('a', key)).toBe(true)
    expect(isRecipientKey('b', key)).toBe(false)
  })
  it('is short once the card has a code', () => {
    expect(recipientLink({ id: 'a', recipientCode: '7km4xq9t2v' })).toBe('https://thirdnod.example/g/7km4xq9t2v')
  })
  it('refuses a missing, short or changed key', () => {
    const key = recipientKey('a')
    expect(isRecipientKey('a', undefined)).toBe(false)
    expect(isRecipientKey('a', '')).toBe(false)
    expect(isRecipientKey('a', key.slice(1))).toBe(false)
    expect(isRecipientKey('a', `${key.slice(0, -1)}${key.endsWith('A') ? 'B' : 'A'}`)).toBe(false)
  })
})
