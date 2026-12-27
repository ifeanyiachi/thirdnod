import { readSession } from '@/lib/active-session'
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
      const { session, suspended } = await readSession(await getHeaders())
      if (suspended) throw new AppError('FORBIDDEN', 'Account suspended')
      if (!session) return null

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
