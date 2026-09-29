import { createFileRoute } from '@tanstack/react-router'
import { count, eq, isNull, min, max } from 'drizzle-orm'
import { apiError, apiResponse, getRequestId } from '@/lib/api-v1'
import { getApiWorkspaceAccess } from '@/lib/api-v1-auth'
import { getOperationalMetricSummary } from '@/lib/operational-metrics'
import { db } from '@/lib/db'
import { outboxEvents, scheduledEvents, webhookEvents, workspaceDailyMetrics } from '@/lib/db/schema'

export const Route = createFileRoute('/api/v1/workspaces/$workspaceId/operations')({
  server: {
    handlers: {
      GET: async ({ request, params }: { request: Request; params: { workspaceId: string } }) => {
        const requestId = getRequestId(request)
        try {
          const access = await getApiWorkspaceAccess(request, params.workspaceId, 'workspace.update')
          if (access.status === 401) return apiError(401, 'UNAUTHORIZED', 'Authentication required', requestId)
          if (access.status === 403) return apiError(403, 'FORBIDDEN', 'Operations access denied', requestId)

          const [[scheduled], [outbox], [webhooks], [analytics], telemetry] = await Promise.all([
            db.select({ pending: count(), oldest: min(scheduledEvents.runAt) })
              .from(scheduledEvents)
              .where(eq(scheduledEvents.status, 'pending')),
            db.select({ pending: count(), oldest: min(outboxEvents.availableAt) })
              .from(outboxEvents)
              .where(eq(outboxEvents.status, 'pending')),
            db.select({ pending: count(), oldest: min(webhookEvents.createdAt) })
              .from(webhookEvents)
              .where(isNull(webhookEvents.processedAt)),
            db.select({ latestMetricDate: max(workspaceDailyMetrics.metricDate) })
              .from(workspaceDailyMetrics)
              .where(eq(workspaceDailyMetrics.workspaceId, params.workspaceId)),
            getOperationalMetricSummary(),
          ])

          const [[scheduledDeadLetter], [outboxDeadLetter]] = await Promise.all([
            db.select({ scheduled: count() }).from(scheduledEvents).where(eq(scheduledEvents.status, 'dead_letter')),
            db.select({ outbox: count() }).from(outboxEvents).where(eq(outboxEvents.status, 'dead_letter')),
          ])

          return apiResponse({
            workspaceId: params.workspaceId,
            queue: {
              scheduledPending: Number(scheduled?.pending ?? 0),
              scheduledOldestAt: scheduled?.oldest?.toISOString() ?? null,
              outboxPending: Number(outbox?.pending ?? 0),
              outboxOldestAt: outbox?.oldest?.toISOString() ?? null,
              scheduledDeadLetter: Number(scheduledDeadLetter?.scheduled ?? 0),
              outboxDeadLetter: Number(outboxDeadLetter?.outbox ?? 0),
            },
            payments: {
              unprocessedWebhooks: Number(webhooks?.pending ?? 0),
              oldestUnprocessedWebhookAt: webhooks?.oldest?.toISOString() ?? null,
            },
            analytics: { latestMetricDate: analytics?.latestMetricDate ?? null },
            telemetry: {
              windowDays: 14,
              measuredFrom: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
              samples: telemetry,
            },
          }, requestId)
        } catch (error) {
          console.error('[api/v1/operations]', { requestId, error })
          return apiError(500, 'INTERNAL_ERROR', 'Unable to load operational metrics', requestId)
        }
      },
    },
  },
})
