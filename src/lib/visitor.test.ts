import { describe, expect, it, vi } from 'vitest'

vi.mock('./auth.functions', () => ({ getSession: vi.fn() }))
vi.mock('./rate-limit', () => ({ rateLimitByHeaders: vi.fn() }))
vi.mock('@tanstack/react-start/server', () => ({ getRequestHeaders: () => new Headers() }))

import { getSession } from './auth.functions'
import { rateLimitByHeaders } from './rate-limit'
import { commenterName, currentVisitor, isOwnRow, limitGuest } from './visitor'

const KEY = 'a'.repeat(48)
const signedIn = (id: string | null) =>
  vi.mocked(getSession).mockResolvedValue((id ? { user: { id } } : null) as Awaited<ReturnType<typeof getSession>>)

describe('currentVisitor', () => {
  it('uses the account when signed in, even if a guest key is sent', async () => {
    signedIn('u1')
    expect(await currentVisitor(KEY)).toEqual({ userId: 'u1', guestKey: null })
  })
  it('hashes a guest key and never returns it raw', async () => {
    signedIn(null)
    const who = await currentVisitor(KEY)
    expect(who.guestKey).toMatch(/^[0-9a-f]{64}$/)
    expect(who.guestKey).not.toBe(KEY)
  })
  it('refuses a guest without a key', async () => {
    signedIn(null)
    await expect(currentVisitor(undefined)).rejects.toThrow('Missing guest key')
  })
})

describe('isOwnRow', () => {
  it('matches only the same user or guest', () => {
    const guest = { userId: null, guestKey: 'g1' }
    expect(isOwnRow(guest, { userId: null, guestKey: 'g1' })).toBe(true)
    expect(isOwnRow(guest, { userId: null, guestKey: 'g2' })).toBe(false)
    expect(isOwnRow({ userId: 'u1', guestKey: null }, { userId: 'u1', guestKey: null })).toBe(true)
  })
  it('gives nobody a comment whose account was deleted', () => {
    const orphan = { userId: null, guestKey: null }
    expect(isOwnRow({ userId: 'u1', guestKey: null }, orphan)).toBe(false)
    expect(isOwnRow({ userId: null, guestKey: 'g1' }, orphan)).toBe(false)
    expect(isOwnRow(null, orphan)).toBe(false)
  })
})

describe('commenterName', () => {
  it('prefers the account, then the guest name, then "A guest"', () => {
    expect(commenterName({ userName: 'Ada', guestName: null, guestKey: null })).toBe('Ada')
    expect(commenterName({ userName: null, guestName: 'Tobi', guestKey: 'g' })).toBe('Tobi')
    expect(commenterName({ userName: null, guestName: null, guestKey: 'g' })).toBe('A guest')
    expect(commenterName({ userName: null, guestName: null, guestKey: null })).toBeNull()
  })
})

describe('limitGuest', () => {
  it('limits guests only', async () => {
    vi.mocked(rateLimitByHeaders).mockResolvedValue({ ok: false, remaining: 0, resetAfterMs: 1 })
    await expect(limitGuest({ userId: null, guestKey: 'g' }, 'comment')).rejects.toThrow('Too many requests')
    await expect(limitGuest({ userId: 'u1', guestKey: null }, 'comment')).resolves.toBeUndefined()
  })
})
