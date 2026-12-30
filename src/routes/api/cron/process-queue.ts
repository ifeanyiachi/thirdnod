import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import { verifyQueueWakeRequest } from '@/lib/queue-wake'
import '@/lib/event-handlers'
import '@/lib/outbox-handlers'
import { getApplicationComposition } from '@/modules/composition-root'
import { processEventQueue } from '@/lib/event-queue'
import { processOutboxQueue } from '@/lib/outbox'
import { processNotificationDeliveries } from '@/lib/notification-worker'
import { checkWhatsAppDeliveries, processWhatsAppDeliveries } from '@/lib/services/whatsapp-dispatch'
import { recordOperationalMetric } from '@/lib/operational-metrics'

export const Route = createFileRoute('/api/cron/process-queue')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        // cron-job.org sends the cron secret; QStash wake-ups (src/lib/queue-wake.ts) are signed.
        if (!verifyCronSecret(request) && !(await verifyQueueWakeRequest(request))) {
          return new Response('Unauthorized', { status: 401 })
        }

        const startedAt = Date.now()
        const [events, outbox] = await Promise.all([
          processEventQueue(),
          processOutboxQueue(),
        ])
        // Deliver notifications after the outbox so intents created by
        // `notification.requested.v1` consumers this run are drained promptly.
        const notificationsStartedAt = Date.now()
        const notifications = await processNotificationDeliveries()
        const commerceReconciliation = await getApplicationComposition().commerce.reconcilePayments()
        await recordOperationalMetric({
          module: 'commerce',
          metric: 'commerce_reconciliation_mismatch_count',
          value: commerceReconciliation.mismatches.length,
          success: commerceReconciliation.mismatches.length === 0,
          metadata: {
            mismatchKinds: commerceReconciliation.mismatches.map((mismatch) => mismatch.kind),
          },
        })
        await recordOperationalMetric({
          module: 'notifications',
          metric: 'notification_delivery_duration_ms',
          value: Date.now() - notificationsStartedAt,
          metadata: {
            delivered: notifications.delivered,
            failed: notifications.failed,
            deadLettered: notifications.deadLettered,
          },
        })
        await recordOperationalMetric({
          module: 'platform',
          metric: 'queue_run_duration_ms',
          value: Date.now() - startedAt,
          metadata: {
            scheduledProcessed: events.processed,
            outboxProcessed: outbox.processed,
            scheduledFailed: events.failed,
            outboxFailed: outbox.failed,
            notificationsDelivered: notifications.delivered,
          },
        })
        // Last, because it waits between messages.
        const whatsAppChecked = await checkWhatsAppDeliveries()
        const whatsAppSent = await processWhatsAppDeliveries()
        return Response.json({
          ...events,
          events,
          outbox,
          notifications,
          commerceReconciliation,
          whatsApp: { checked: whatsAppChecked, sent: whatsAppSent },
          timestamp: new Date().toISOString(),
        })
      },
    },
  },
})
