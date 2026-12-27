import { createFileRoute } from '@tanstack/react-router'
import { env } from '@/lib/env'
import { writeAuditLog } from '@/lib/audit'
import { getRequestId } from '@/lib/api-v1'
import { recordOperationalMetric } from '@/lib/operational-metrics'
import { getApplicationComposition } from '@/modules/composition-root'
import { parseMajorAmountToMinor } from '@/modules/commerce/domain/payment'
import { createBachsPaymentProvider } from '@/modules/commerce/infrastructure/bachs-provider'
import { applyPaymentRefundWebhook } from '@/lib/payment-refund-webhook'
import { publishNodForPaidOrder } from '@/lib/nod-publish'
import { kickQueue } from '@/lib/queue-kick'
import {
  createPaymentProviderConfiguration,
  createPaymentProviderRegistry,
} from '@/modules/commerce/infrastructure/payment-provider-registry'

export const Route = createFileRoute('/api/webhooks/bachs')({
  server: {
    handlers: {
      POST: async ({ request }: { request: Request }) => {
        const requestId = getRequestId(request)
        const startedAt = Date.now()

        if (env.PAYMENT_PROVIDER !== 'bachs') {
          return new Response('Bachs provider is not selected', {
            status: 503,
            headers: { 'x-request-id': requestId },
          })
        }

        const configuration = createPaymentProviderConfiguration({
          PAYMENT_PROVIDER: env.PAYMENT_PROVIDER,
          PAYSTACK_SECRET_KEY: env.PAYSTACK_SECRET_KEY,
          PAYSTACK_WEBHOOK_SECRET: env.PAYSTACK_WEBHOOK_SECRET,
          BACHS_API_KEY: env.BACHS_API_KEY,
          BACHS_WEBHOOK_SECRET: env.BACHS_WEBHOOK_SECRET,
          BACHS_API_BASE_URL: env.BACHS_API_BASE_URL,
          PAYMENT_WEBHOOK_TOLERANCE_SECONDS: env.PAYMENT_WEBHOOK_TOLERANCE_SECONDS,
        })
        const provider = createPaymentProviderRegistry({
          bachs: (selected) => createBachsPaymentProvider(selected),
        }).resolve(configuration)

        const body = await request.text()
        if (!provider.verifyWebhook({ rawBody: body, headers: request.headers })) {
          return new Response('Invalid signature', {
            status: 401,
            headers: { 'x-request-id': requestId },
          })
        }

        let events
        try {
          events = provider.parseWebhook({ rawBody: body })
        } catch {
          return new Response('Invalid webhook payload', {
            status: 400,
            headers: { 'x-request-id': requestId },
          })
        }

        for (const event of events) {
          const currency = event.currency || 'NGN'
          const result = await getApplicationComposition().commerce.handlePaymentWebhook({
            provider: 'bachs',
            externalEventId: event.externalEventId,
            eventType: event.eventType,
            providerReference: event.providerReference ?? event.providerPaymentId,
            providerPaymentId: event.providerPaymentId,
            providerCheckoutId: event.providerCheckoutId,
            localPaymentId: event.localPaymentId,
            localOrderId: event.localOrderId,
            status: event.status,
            amount: event.amount,
            amountMinor: parseMajorAmountToMinor(event.amount, currency),
            currency,
            paidAt: event.paidAt,
            metadata: event.metadata,
            payload: event.payload,
            requestId,
          })

          // A nod with a gift goes out once its payment succeeds (the outbox
          // consumer retries this if it fails here).
          if (result.transition === 'completed' && result.orderId) {
            await publishNodForPaidOrder(result.orderId).catch((err) =>
              console.error('[bachs webhook] Publishing the paid nod failed:', err),
            )
            // Run the committed payment.completed.v1 now, not at the next process-queue.
            kickQueue()
          }
          // The refund of a payment for a cancelled order.
          if (result.transition === 'late') kickQueue()

          await writeAuditLog({
            action: 'payment.webhook.received',
            resourceType: 'bachs_event',
            resourceId: event.externalEventId,
            requestId,
            metadata: {
              eventType: event.eventType,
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
              provider: 'bachs',
              duplicate: result.duplicate,
              eventType: event.eventType,
              transition: result.transition,
            },
          })
        }

        const refundEvents = provider.parseRefundWebhook?.({ rawBody: body }) ?? []
        for (const refundEvent of refundEvents) {
          const result = await applyPaymentRefundWebhook(refundEvent)
          await writeAuditLog({
            action: 'payment.refund_webhook.received',
            resourceType: 'bachs_refund_event',
            resourceId: refundEvent.externalEventId,
            requestId,
            metadata: {
              eventType: refundEvent.eventType,
              applied: result.applied,
              paymentId: result.paymentId,
              providerRefundId: refundEvent.providerRefundId,
            },
          })
        }

        return new Response('OK', {
          status: 200,
          headers: { 'x-request-id': requestId },
        })
      },
    },
  },
})
