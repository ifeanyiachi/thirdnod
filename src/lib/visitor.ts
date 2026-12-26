import { createHash } from 'node:crypto'
import { z } from 'zod/v4'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { getSession } from './auth.functions'
import { GUEST_KEY_PATTERN } from './group-reveal'
import { rateLimitByHeaders } from './rate-limit'

/**
 * Who is reacting or commenting: a signed-in user, or a guest told apart by a random key their
 * browser keeps (`getGuestKey`). Only the key's hash is stored, and it is never sent to the page.
 */
export type Visitor = { userId: string; guestKey: null } | { userId: null; guestKey: string }

export const guestKeySchema = z.string().regex(GUEST_KEY_PATTERN)
export const guestNameSchema = z.string().trim().max(80)

export async function currentVisitor(guestKey: string | undefined): Promise<Visitor> {
  const session = await getSession()
  if (session) return { userId: session.user.id, guestKey: null }
  if (!guestKey) throw new Error('Missing guest key')
  return { userId: null, guestKey: createHash('sha256').update(guestKey).digest('hex') }
}

export function isOwnRow(who: Visitor | null, row: { userId: string | null; guestKey: string | null }): boolean {
  if (!who) return false
  return who.userId ? row.userId === who.userId : row.guestKey === who.guestKey
}

/** The name shown on a comment: the account's, else what the guest signed with. */
export function commenterName(row: { userName: string | null; guestName: string | null; guestKey: string | null }) {
  return row.userName ?? (row.guestKey ? row.guestName || 'A guest' : null)
}

const LIMITS = {
  react: { name: 'public-react', limit: 60, windowMs: 60_000 },
  comment: { name: 'public-comment', limit: 10, windowMs: 10 * 60_000 },
}

/** Caps guests per IP address; people with an account aren't limited. */
export async function limitGuest(who: Visitor, action: keyof typeof LIMITS) {
  if (who.userId) return
  const { ok } = await rateLimitByHeaders(getRequestHeaders(), LIMITS[action])
  if (!ok) throw new Error('Too many requests, try again in a few minutes')
}
