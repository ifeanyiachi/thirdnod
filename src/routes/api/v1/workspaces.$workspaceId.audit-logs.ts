import { createFileRoute } from '@tanstack/react-router'
import { desc, eq } from 'drizzle-orm'
import { apiError, apiResponse, getRequestId } from '@/lib/api-v1'
import { getApiWorkspaceAccess } from '@/lib/api-v1-auth'
import { db } from '@/lib/db'
import { auditLogs, users } from '@/lib/db/schema'

export const Route = createFileRoute('/api/v1/workspaces/$workspaceId/audit-logs')({
  server: {
    handlers: {
      GET: async ({ request, params }: { request: Request; params: { workspaceId: string } }) => {
        const requestId = getRequestId(request)
        try {
          const access = await getApiWorkspaceAccess(request, params.workspaceId, 'workspace.update')
          if (access.status === 401) return apiError(401, 'UNAUTHORIZED', 'Authentication required', requestId)
          if (access.status === 403) return apiError(403, 'FORBIDDEN', 'Audit access denied', requestId)

          const url = new URL(request.url)
          const requestedLimit = Number(url.searchParams.get('limit') ?? 50)
          const limit = Number.isInteger(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 50
          const rows = await db
            .select({
              id: auditLogs.id,
              action: auditLogs.action,
              resourceType: auditLogs.resourceType,
              resourceId: auditLogs.resourceId,
              requestId: auditLogs.requestId,
              metadata: auditLogs.metadata,
              createdAt: auditLogs.createdAt,
              actor: users.displayName,
              actorName: users.name,
            })
            .from(auditLogs)
            .leftJoin(users, eq(users.id, auditLogs.actorUserId))
            .where(eq(auditLogs.workspaceId, params.workspaceId))
            .orderBy(desc(auditLogs.createdAt))
            .limit(limit)

          return apiResponse({
            workspaceId: params.workspaceId,
            logs: rows.map((row) => ({
              id: row.id,
              action: row.action,
              resourceType: row.resourceType,
              resourceId: row.resourceId,
              requestId: row.requestId,
              metadata: row.metadata,
              createdAt: row.createdAt,
              actorName: row.actor ?? row.actorName ?? null,
            })),
          }, requestId)
        } catch (error) {
          console.error('[api/v1/audit-logs]', { requestId, error })
          return apiError(500, 'INTERNAL_ERROR', 'Unable to load audit logs', requestId)
        }
      },
    },
  },
})
