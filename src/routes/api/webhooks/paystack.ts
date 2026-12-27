import { createFileRoute } from '@tanstack/react-router'
import { getApplicationComposition } from '@/modules/composition-root'
import { deriveWebhookEventId } from '@/modules/commerce/infrastructure/drizzle-commerce-repository'
import {
  parsePaystackWebhook,
  verifyPaystackSignature,
} from '@/modules/commerce/infrastructure/paystack-provider'
import { writeAuditLog } from '@/lib/audit'
import { getRequestId } from '@/lib/api-v1'
import { recordOperationalMetric } from '@/lib/operational-metrics'
import { publishNodForPaidOrder } from '@/lib/nod-publish'
import { kickQueue } from '@/lib/queue-kick'

export const Route = createFileRoute('/api/webhooks/paystack')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const requestId = getRequestId(request)
        const startedAt = Date.now()
        const secret = process.env.PAYSTACK_WEBHOOK_SECRET
        if (!secret) return new Response('Webhook not configured', { status: 500 })

        const body = await request.text()
        if (!verifyPaystackSignature(body, request.headers.get('x-paystack-signature'), secret)) {
          return new Response('Invalid signature', { status: 401 })
        }

        const event = JSON.parse(body) as {
          event?: unknown
          data?: { id?: unknown; reference?: unknown }
        }
        const externalEventId = deriveWebhookEventId(body, event)

        const result = await getApplicationComposition().commerce.handlePaymentWebhook(
          parsePaystackWebhook({ rawBody: body, externalEventId, requestId }),
        )

        // A nod with a gift goes out once its payment succeeds (the outbox
        // consumer retries this if it fails here).
        if (result.transition === 'completed' && result.orderId) {
          await publishNodForPaidOrder(result.orderId).catch((err) =>
            console.error('[paystack webhook] Publishing the paid nod failed:', err),
          )
          // Run the committed payment.completed.v1 now, not at the next process-queue.
          kickQueue()
        }
        // The refund of a payment for a cancelled order.
        if (result.transition === 'late') kickQueue()

        await writeAuditLog({
          action: 'payment.webhook.received',
          resourceType: 'paystack_event',
          resourceId: externalEventId,
          requestId,
          metadata: {
            eventType: event.event ?? 'unknown',
            duplicate: result.duplicate,
            transition: result.transition,
            paymentId: result.paymentId,
            orderId: result.orderId,
          },
        })

        await recordOperationalMetric({
          module: 'commerce',
          metric: 'payment_webhook_duration_ms',
          value: Date.now() - startedAt,
          metadata: {
            duplicate: result.duplicate,
            eventType: event.event ?? 'unknown',
            transition: result.transition,
          },
        })

        return new Response('OK', {
          status: 200,
          headers: { 'x-request-id': requestId },
        })
      },
    },
  },
})

// Export the canonical derivation so replay tooling uses the same key as the
// production route without reaching into the database adapter.
export { deriveWebhookEventId }
