import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and } from 'drizzle-orm'
import { readSession } from './active-session'
import { db } from './db'
import { workspaceMembers } from './db/schema'

export const getSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    return (await readSession(getRequestHeaders())).session
  },
)

export const ensureSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { session, suspended } = await readSession(getRequestHeaders())
    if (suspended) throw new Error('Account suspended')
    if (!session) throw new Error('Unauthorized')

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
