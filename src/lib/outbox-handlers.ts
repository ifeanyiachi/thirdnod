import { registerOutboxHandler } from './outbox'
import { refreshAnalyticsReadModels } from './services/analytics-read-models'
import { recordOperationalMetric } from './operational-metrics'
import { invalidateCacheFromEvent } from './cache'
import { getApplicationComposition } from '@/modules/composition-root'
import { LATE_PAYMENT_EVENT } from '@/modules/commerce/infrastructure/drizzle-commerce-repository'
import { refundLatePayment } from './services/late-payment'
import type { OutboxPayload } from './db/schema'

// Canonical, versioned analytics-refresh event. The payload mirrors the
// `analytics.refresh.requested.v1` contract in `src/modules/shared/events.ts`.
export const ANALYTICS_REFRESH_EVENT = 'analytics.refresh.requested.v1'

// Validate the event payload at the async boundary. An invalid payload throws,
// which the outbox worker records and dead-letters instead of running a refresh
// over a bad window.
function parseAnalyticsRefreshPayload(payload: OutboxPayload): {
  from: string
  to: string
  workspaceId?: string
} {
  const from = typeof payload.from === 'string' && payload.from.trim().length > 0 ? payload.from : undefined
  const to = typeof payload.to === 'string' && payload.to.trim().length > 0 ? payload.to : undefined
  if (!from || !to) {
    throw new Error(`Invalid ${ANALYTICS_REFRESH_EVENT} payload: 'from' and 'to' ISO dates are required`)
  }
  const workspaceId = typeof payload.workspaceId === 'string' ? payload.workspaceId : undefined
  return { from, to, workspaceId }
}

registerOutboxHandler(ANALYTICS_REFRESH_EVENT, async (payload) => {
  const { from, to, workspaceId } = parseAnalyticsRefreshPayload(payload)
  await refreshAnalyticsReadModels({ from, to, workspaceId })
  if (workspaceId) {
    await invalidateCacheFromEvent({ namespace: 'analytics', key: workspaceId })
  } else {
    await invalidateCacheFromEvent({ namespace: 'analytics' })
  }
})

// Deprecated alias for the pre-versioning event name. Kept so any rows enqueued
// under the old `{ date }` shape still drain; new producers must emit
// `analytics.refresh.requested.v1`.
registerOutboxHandler('analytics.refresh_day', async (payload) => {
  const date = typeof payload.date === 'string' && payload.date.trim().length > 0
    ? payload.date
    : new Date().toISOString().slice(0, 10)
  const workspaceId = typeof payload.workspaceId === 'string' ? payload.workspaceId : undefined
  await refreshAnalyticsReadModels({ from: date, to: date, workspaceId })
  if (workspaceId) {
    await invalidateCacheFromEvent({ namespace: 'analytics', key: workspaceId })
  } else {
    await invalidateCacheFromEvent({ namespace: 'analytics' })
  }
})

// ── Recognition / points consumers (Phase 4) ──────────────────────────────
//
// Side effects for recognition and points moved behind the versioned event
// boundary. The publisher (`createOutboxEventPublisher`) flattens the envelope's
// `workspaceId` and `occurredAt` into the payload, so refresh the read models for
// that workspace and day. Both handlers are idempotent (the refresh recomputes
// from source tables; the consumer ledger makes replay a no-op), so a crash or
// replay never double-counts.

function refreshDayForEvent(payload: OutboxPayload) {
  const workspaceId = typeof payload.workspaceId === 'string' ? payload.workspaceId : undefined
  const occurredAt =
    typeof payload.occurredAt === 'string' && payload.occurredAt.trim().length > 0
      ? payload.occurredAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10)
  return refreshAnalyticsReadModels({ from: occurredAt, to: occurredAt, workspaceId })
}

registerOutboxHandler('recognition.published.v1', async (payload) => {
  await refreshDayForEvent(payload)
  if (typeof payload.workspaceId === 'string') {
    await invalidateCacheFromEvent({ namespace: 'analytics', key: payload.workspaceId })
  }
  await invalidateCacheFromEvent({ namespace: 'public_wall' })
})

registerOutboxHandler('points.transferred.v1', async (payload) => {
  await refreshDayForEvent(payload)
  if (typeof payload.workspaceId === 'string') {
    await invalidateCacheFromEvent({ namespace: 'analytics', key: payload.workspaceId })
  }
})

registerOutboxHandler('cache.invalidated.v1', async (payload) => {
  const namespace = typeof payload.namespace === 'string' ? payload.namespace : undefined
  const reason = typeof payload.reason === 'string' ? payload.reason : undefined
  if (
    namespace !== 'catalog' &&
    namespace !== 'workspace_settings' &&
    namespace !== 'public_wall' &&
    namespace !== 'public_profile' &&
    namespace !== 'analytics'
  ) {
    throw new Error('Invalid cache.invalidated.v1 namespace')
  }
  if (typeof reason !== 'string' || reason.trim().length === 0) {
    throw new Error('Invalid cache.invalidated.v1 reason')
  }
  await invalidateCacheFromEvent({
    namespace,
    key: typeof payload.key === 'string' ? payload.key : undefined,
  })
})

// ── Commerce consumers (Phase 6) ──────────────────────────────────────────
// Payment/order transitions are committed by Commerce. Fulfillment is a
// replayable post-commit consumer so a provider retry can never create a
// second charge, credit, or gift link.
registerOutboxHandler('payment.completed.v1', async (payload) => {
  const paymentId = typeof payload.paymentId === 'string' ? payload.paymentId : ''
  const providerReference = typeof payload.providerReference === 'string' ? payload.providerReference : ''
  if (!paymentId || !providerReference) {
    throw new Error('Invalid payment.completed.v1 payload: paymentId and providerReference are required')
  }
  await getApplicationComposition().commerce.fulfillCompletedPayment(paymentId)
  await invalidateCacheFromEvent({ namespace: 'catalog' })
})

// Its order was cancelled before the money came, so nothing was delivered: send the money back.
registerOutboxHandler(LATE_PAYMENT_EVENT, async (payload) => {
  if (typeof payload.paymentId !== 'string') throw new Error(`Invalid ${LATE_PAYMENT_EVENT} payload: paymentId is required`)
  await refundLatePayment(payload.paymentId)
})

// ── Notification consumers (Phase 5) ───────────────────────────────────────
//
// A domain event asking for a notification creates a durable intent. The intent
// is idempotent on `(channel, dedupeKey)`, so replaying the event never produces
// a duplicate message. The delivery worker (`processNotificationDeliveries`)
// drains intents separately.

registerOutboxHandler('notification.requested.v1', async (payload) => {
  const recipientUserId = typeof payload.recipientUserId === 'string' ? payload.recipientUserId : ''
  const template = typeof payload.template === 'string' ? payload.template : ''
  const notificationId = typeof payload.notificationId === 'string' ? payload.notificationId : ''
  if (!recipientUserId || !template || !notificationId) {
    throw new Error('Invalid notification.requested.v1 payload: recipientUserId, template, notificationId are required')
  }

  await getApplicationComposition().notifications.requestNotification({
    recipientUserId,
    template,
    title: typeof payload.title === 'string' ? payload.title : template,
    body: typeof payload.body === 'string' ? payload.body : null,
    data:
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : {},
    workspaceId: typeof payload.workspaceId === 'string' ? payload.workspaceId : null,
    channel: payload.channel === 'email' ? 'email' : 'in_app',
    dedupeKey: `notification-requested:${notificationId}`,
  })
})

registerOutboxHandler('notification.delivered.v1', async (payload) => {
  await recordOperationalMetric({
    module: 'notifications',
    metric: 'notification_delivery_duration_ms',
    value: 0,
    metadata: {
      notificationId: typeof payload.notificationId === 'string' ? payload.notificationId : null,
      providerMessageId: typeof payload.providerMessageId === 'string' ? payload.providerMessageId : null,
      channel: typeof payload.channel === 'string' ? payload.channel : null,
    },
  })
})
