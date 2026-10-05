import { eq } from 'drizzle-orm'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { AppError } from '../../shared/errors'
import { asUserId } from '../../shared/ids'
import type { AuthContextPort } from '../../shared/ports'

/**
 * Resolves request headers for the current call. Server functions pass the
 * ambient `getRequestHeaders()`; API routes pass `() => request.headers`.
 */
export type HeaderSource = () => Headers | Promise<Headers>

/**
 * Identity adapter over Better Auth. It resolves the authenticated user only —
 * workspace scoping and role resolution belong to the Workspaces access port —
 * so product modules never call `auth.api` directly.
 */
export function createBetterAuthAuthContext(
  getHeaders: HeaderSource,
): AuthContextPort {
  return {
    async getCurrentContext() {
      const headers = await getHeaders()
      const session = await auth.api.getSession({ headers })
      if (!session?.user) return null

      const [user] = await db
        .select({ status: users.status })
        .from(users)
        .where(eq(users.id, session.user.id))
        .limit(1)

      if (user?.status === 'suspended' || user?.status === 'banned') {
        throw new AppError('FORBIDDEN', 'Account suspended')
      }

      return {
        userId: asUserId(session.user.id),
        sessionId: session.session?.id ?? null,
        workspaceId: null,
        memberId: null,
        effectiveRole: null,
      }
    },
  }
}
