import { eq } from 'drizzle-orm'
import { auth } from './auth'
import { db } from './db'
import { sessions, users } from './db/schema'

export type Session = NonNullable<Awaited<ReturnType<typeof auth.api.getSession>>>

/**
 * Who is calling, checked against the database. Better Auth trusts the browser's own signed copy
 * of a session for 5 minutes, so on its own it would keep letting in someone who was suspended or
 * signed out everywhere. Every check of who is signed in has to go through here.
 */
export async function readSession(headers: Headers): Promise<{ session: Session | null; suspended: boolean }> {
  const session = await auth.api.getSession({ headers })
  if (!session?.user) return { session: null, suspended: false }

  const [account] = await db
    .select({ status: users.status })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, session.session.id))
    .limit(1)

  if (!account) return { session: null, suspended: false }
  if (account.status === 'suspended' || account.status === 'banned') return { session: null, suspended: true }
  return { session, suspended: false }
}
