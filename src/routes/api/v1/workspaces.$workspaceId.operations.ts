import { createFileRoute } from '@tanstack/react-router'
import { count, eq, isNull, max } from 'drizzle-orm'
import { apiError, apiResponse, getRequestId } from '@/lib/api-v1'
import { getApiWorkspaceAccess } from '@/lib/api-v1-auth'
import { getOperationalMetricSummary } from '@/lib/operational-metrics'
import { getEventQueueMetrics } from '@/lib/event-queue'
import { getOutboxMetrics } from '@/lib/outbox'
import { evaluateOperationalAlerts } from '@/lib/operations-alerts'
import { getReadCacheStats } from '@/lib/cache'
import { db } from '@/lib/db'
import { webhookEvents, workspaceDailyMetrics } from '@/lib/db/schema'

export const Route = createFileRoute('/api/v1/workspaces/$workspaceId/operations')({
  server: {
    handlers: {
      GET: async ({ request, params }: { request: Request; params: { workspaceId: string } }) => {
        const requestId = getRequestId(request)
        try {
          const access = await getApiWorkspaceAccess(request, params.workspaceId, 'workspace.update')
          if (access.status === 401) return apiError(401, 'UNAUTHORIZED', 'Authentication required', requestId)
          if (access.status === 403) return apiError(403, 'FORBIDDEN', 'Operations access denied', requestId)

          const [scheduled, outbox, [webhooks], [analytics], telemetry] = await Promise.all([
            getEventQueueMetrics(),
            getOutboxMetrics(),
            db.select({ pending: count() })
              .from(webhookEvents)
              .where(isNull(webhookEvents.processedAt)),
            db.select({ latestMetricDate: max(workspaceDailyMetrics.metricDate) })
              .from(workspaceDailyMetrics)
              .where(eq(workspaceDailyMetrics.workspaceId, params.workspaceId)),
            getOperationalMetricSummary(),
          ])

          const alerts = evaluateOperationalAlerts({
            scheduled,
            outbox,
            webhookPending: Number(webhooks?.pending ?? 0),
            telemetry,
          })

          return apiResponse({
            workspaceId: params.workspaceId,
            queue: {
              scheduledPending: scheduled.pending,
              scheduledProcessing: scheduled.processing,
              scheduledFailed: scheduled.failed,
              scheduledOldestAt: scheduled.oldestPendingAt?.toISOString() ?? null,
              scheduledDeadLetter: scheduled.deadLetter,
              outboxPending: outbox.pending,
              outboxProcessing: outbox.processing,
              outboxFailed: outbox.failed,
              outboxOldestAt: outbox.oldestPendingAt?.toISOString() ?? null,
              outboxDeadLetter: outbox.deadLetter,
            },
            payments: { unprocessedWebhooks: Number(webhooks?.pending ?? 0) },
            analytics: { latestMetricDate: analytics?.latestMetricDate ?? null },
            telemetry: {
              windowDays: 14,
              measuredFrom: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
              samples: telemetry,
            },
            cache: getReadCacheStats(),
            alerts,
          }, requestId)
        } catch (error) {
          console.error('[api/v1/operations]', { requestId, error })
          return apiError(500, 'INTERNAL_ERROR', 'Unable to load operational metrics', requestId)
        }
      },
    },
  },
})
