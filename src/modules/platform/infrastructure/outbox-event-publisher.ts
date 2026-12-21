import { enqueueOutboxEvent } from '@/lib/outbox'
import { kickQueue } from '@/lib/queue-kick'
import type { EventEnvelope } from '../../shared/events'
import type { EventPublisher } from '../../shared/ports'

/**
 * Durable EventPublisher. It writes the versioned envelope to the transactional
 * outbox so events survive a crash and are replayable by the outbox worker.
 *
 * The envelope is published after the business transaction commits (the module
 * application calls `publish` once the repository returns), which matches the
 * "publish durable events after commit" contract. The envelope's `dedupeKey`
 * makes the enqueue idempotent, and the envelope metadata (`eventId`,
 * `workspaceId`, `occurredAt`) is flattened into the stored payload so flat
 * outbox handlers can read it without reconstructing the envelope.
 */
export function createOutboxEventPublisher(): EventPublisher {
  return {
    async publish<TPayload>(event: EventEnvelope<TPayload>) {
      const payload =
        event.payload && typeof event.payload === 'object' && !Array.isArray(event.payload)
          ? (event.payload as Record<string, unknown>)
          : { value: event.payload as unknown }

      await enqueueOutboxEvent({
        eventType: event.eventType,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        dedupeKey: event.dedupeKey,
        payload: {
          ...payload,
          eventId: event.eventId,
          workspaceId: event.workspaceId,
          occurredAt: event.occurredAt.toISOString(),
        },
      })
      kickQueue()
    },
  }
}
