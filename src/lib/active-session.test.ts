import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getSession, limit } = vi.hoisted(() => ({ getSession: vi.fn(), limit: vi.fn() }))

vi.mock('./auth', () => ({ auth: { api: { getSession } } }))
vi.mock('./db', () => {
  const query = { from: () => query, innerJoin: () => query, where: () => query, limit }
  return { db: { select: () => query } }
})

import { readSession } from './active-session'

// What the browser's signed copy says. The database row has to win over it.
const session = { user: { id: 'u1', email: 'a@example.com', emailVerified: true }, session: { id: 's1' } }
const signedOut = { session: null, suspended: false }

beforeEach(() => {
  getSession.mockResolvedValue(session)
})

describe('readSession', () => {
  it.each([
    ['an active, verified account', [{ status: 'active', emailVerified: true }], { session, suspended: false }],
    ['an unverified email', [{ status: 'active', emailVerified: false }], signedOut],
    ['an email with no verified value', [{ status: 'active', emailVerified: null }], signedOut],
    ['a session that was deleted', [], signedOut],
    ['a suspended account', [{ status: 'suspended', emailVerified: true }], { session: null, suspended: true }],
    ['a banned account', [{ status: 'banned', emailVerified: false }], { session: null, suspended: true }],
  ])('%s', async (_label, rows, expected) => {
    limit.mockResolvedValue(rows)
    expect(await readSession(new Headers())).toEqual(expected)
  })

  it('no session', async () => {
    getSession.mockResolvedValue(null)
    expect(await readSession(new Headers())).toEqual(signedOut)
  })
})
