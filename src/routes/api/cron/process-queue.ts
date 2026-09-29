import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import '@/lib/event-handlers'
import '@/lib/outbox-handlers'
import { processEventQueue } from '@/lib/event-queue'
import { processOutboxQueue } from '@/lib/outbox'
import { recordOperationalMetric } from '@/lib/operational-metrics'

export const Route = createFileRoute('/api/cron/process-queue')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const startedAt = Date.now()
        const [events, outbox] = await Promise.all([
          processEventQueue(),
          processOutboxQueue(),
        ])
        await recordOperationalMetric({
          module: 'platform',
          metric: 'queue_run_duration_ms',
          value: Date.now() - startedAt,
          metadata: {
            scheduledProcessed: events.processed,
            outboxProcessed: outbox.processed,
            scheduledFailed: events.failed,
            outboxFailed: outbox.failed,
          },
        })
        return Response.json({
          ...events,
          events,
          outbox,
          timestamp: new Date().toISOString(),
        })
      },
    },
  },
})
