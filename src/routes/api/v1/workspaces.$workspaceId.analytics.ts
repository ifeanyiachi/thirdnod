import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/v4'
import { apiError, apiResponse, getRequestId } from '@/lib/api-v1'
import { getApiWorkspaceAccess } from '@/lib/api-v1-auth'
import { getAnalyticsOverviewForWorkspace } from '@/lib/workspace-analytics.functions'

const querySchema = z.object({
  dateRange: z.enum(['month', 'quarter', 'year', 'all']).default('month'),
})

export const Route = createFileRoute('/api/v1/workspaces/$workspaceId/analytics')({
  server: {
    handlers: {
      GET: async ({ request, params }: { request: Request; params: { workspaceId: string } }) => {
        const requestId = getRequestId(request)
        try {
          const access = await getApiWorkspaceAccess(request, params.workspaceId, 'analytics.view')
          if (access.status === 401) return apiError(401, 'UNAUTHORIZED', 'Authentication required', requestId)
          if (access.status === 403) return apiError(403, 'FORBIDDEN', 'Analytics access denied', requestId)

          const parsed = querySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams))
          if (!parsed.success) {
            return apiError(400, 'BAD_REQUEST', 'Invalid analytics query', requestId, parsed.error.flatten())
          }

          const analytics = await getAnalyticsOverviewForWorkspace(params.workspaceId, parsed.data.dateRange)
          return apiResponse({ workspaceId: params.workspaceId, dateRange: parsed.data.dateRange, ...analytics }, requestId)
        } catch (error) {
          console.error('[api/v1/analytics]', { requestId, error })
          return apiError(500, 'INTERNAL_ERROR', 'Unable to load workspace analytics', requestId)
        }
      },
    },
  },
})
