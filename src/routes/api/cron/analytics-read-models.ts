import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import { refreshAnalyticsReadModels } from '@/lib/services/analytics-read-models'
import { recordOperationalMetric } from '@/lib/operational-metrics'

export const Route = createFileRoute('/api/cron/analytics-read-models')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const to = new Date()
        to.setUTCDate(to.getUTCDate() - 1)
        const from = new Date(to)
        from.setUTCDate(from.getUTCDate() - 2)

        const startedAt = Date.now()
        try {
          await refreshAnalyticsReadModels({ from, to })
        } finally {
          await recordOperationalMetric({
            module: 'analytics',
            metric: 'analytics_refresh_duration_ms',
            value: Date.now() - startedAt,
            metadata: {
              from: from.toISOString().slice(0, 10),
              to: to.toISOString().slice(0, 10),
            },
          })
        }

        return Response.json({
          refreshedFrom: from.toISOString().slice(0, 10),
          refreshedTo: to.toISOString().slice(0, 10),
          timestamp: new Date().toISOString(),
        })
      },
    },
  },
})
