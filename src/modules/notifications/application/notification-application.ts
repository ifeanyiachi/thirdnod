import { assertVersionedEventEnvelope, createEventEnvelope } from '../../shared/events'
import { asWorkspaceId } from '../../shared/ids'
import { decideDeliveryTransition } from '../domain/notification-delivery'
import type {
  NotificationApplication,
  NotificationApplicationDependencies,
  NotificationIntentRecord,
} from './contracts'

const ALERT_AGE_MS = 15 * 60 * 1000

export function createNotificationApplication(
  deps: NotificationApplicationDependencies,
): NotificationApplication {
  const channelByName = new Map(deps.channels.map((channel) => [channel.name, channel]))

  async function publishDelivered(intent: NotificationIntentRecord, providerMessageId: string) {
    const event = createEventEnvelope(
      {
        eventType: 'notification.delivered.v1',
        producer: 'notifications',
        aggregateType: 'notification',
        aggregateId: intent.id,
        workspaceId: intent.workspaceId ? asWorkspaceId(intent.workspaceId) : null,
        dedupeKey: `notification:${intent.id}:delivered`,
        payload: {
          notificationId: intent.id,
          providerMessageId,
          channel: intent.channel,
        },
      },
      { nextEventId: deps.nextEventId, now: deps.now },
    )
    assertVersionedEventEnvelope(event)
    await deps.events.publish(event)
  }

  return {
    async requestNotification(input) {
      return deps.repository.createIntent(input)
    },

    async processDeliveries(batchSize = 50) {
      const recovery = await deps.repository.recoverAbandoned()
      const due = await deps.repository.claimDue(batchSize)

      let delivered = 0
      let failed = 0
      let deadLettered = recovery.deadLettered

      for (const intent of due) {
        const channel = channelByName.get(intent.channel)
        if (!channel) {
          // Unknown channel is a permanent contract error; dead-letter now
          // instead of burning the retry budget.
          await deps.repository.applyTransition({
            intentId: intent.id,
            attempt: intent.attempts,
            transition: {
              status: 'dead_letter',
              providerMessageId: null,
              lastError: `No channel registered for ${intent.channel}`,
              availableAt: null,
              deliveredAt: null,
              attemptStatus: 'failed',
            },
          })
          failed++
          deadLettered++
          continue
        }

        try {
          const { providerMessageId } = await channel.deliver(intent)
          const transition = decideDeliveryTransition({
            attempts: intent.attempts,
            maxAttempts: intent.maxAttempts,
            outcome: { ok: true, providerMessageId },
            now: deps.now(),
          })
          await deps.repository.applyTransition({ intentId: intent.id, attempt: intent.attempts, transition })
          await publishDelivered(intent, providerMessageId)
          delivered++
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Unknown delivery error'
          const transition = decideDeliveryTransition({
            attempts: intent.attempts,
            maxAttempts: intent.maxAttempts,
            outcome: { ok: false, error: message },
            now: deps.now(),
          })
          await deps.repository.applyTransition({ intentId: intent.id, attempt: intent.attempts, transition })
          failed++
          if (transition.status === 'dead_letter') deadLettered++
        }
      }

      const metrics = await deps.repository.getMetrics()
      if (metrics.oldestPendingAgeMs > ALERT_AGE_MS || metrics.deadLetter > 0) {
        console.error('[queue.alert]', {
          queue: metrics.queue,
          oldestPendingAgeMs: metrics.oldestPendingAgeMs,
          deadLetter: metrics.deadLetter,
          pending: metrics.pending,
        })
      }

      return { delivered, failed, deadLettered, recovered: recovery.recovered, metrics }
    },
  }
}
