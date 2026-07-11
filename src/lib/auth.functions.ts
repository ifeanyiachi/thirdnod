import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and } from 'drizzle-orm'
import { auth } from './auth'
import { db } from './db'
import { users, workspaceMembers } from './db/schema'

export const getSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    const headers = getRequestHeaders()
    const session = await auth.api.getSession({ headers })
    return session
  },
)

export const ensureSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    const headers = getRequestHeaders()
    const session = await auth.api.getSession({ headers })
    if (!session) {
      throw new Error('Unauthorized')
    }

    const [user] = await db
      .select({ status: users.status })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1)

    if (user?.status === 'suspended' || user?.status === 'banned') {
      throw new Error('Account suspended')
    }

    await db
      .update(workspaceMembers)
      .set({ status: 'active' })
      .where(
        and(
          eq(workspaceMembers.userId, session.user.id),
          eq(workspaceMembers.status, 'pending_claim'),
        ),
      )

    return session
  },
)
