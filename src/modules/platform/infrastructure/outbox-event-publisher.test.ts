import { describe, expect, it, vi, beforeEach } from 'vitest'
import { asEventId, asRecognitionId, asUserId, asWorkspaceId } from '../../shared/ids'
import type { VersionedEventEnvelope } from '../../shared/events'

const enqueueOutboxEvent = vi.fn(async () => 'outbox-row-1')
vi.mock('@/lib/outbox', () => ({ enqueueOutboxEvent }))
const kickQueue = vi.fn()
vi.mock('@/lib/queue-kick', () => ({ kickQueue }))

const { createOutboxEventPublisher } = await import('./outbox-event-publisher')

const envelope: VersionedEventEnvelope<'recognition.published.v1'> = {
  eventId: asEventId('event-1'),
  eventType: 'recognition.published.v1',
  eventVersion: 1,
  producer: 'recognition',
  aggregateType: 'recognition',
  aggregateId: 'recognition-1',
  workspaceId: asWorkspaceId('workspace-1'),
  occurredAt: new Date('2026-10-01T12:00:00.000Z'),
  dedupeKey: 'recognition:recognition-1:published',
  payload: {
    recognitionId: asRecognitionId('recognition-1'),
    senderUserId: asUserId('sender-1'),
    recipientUserId: asUserId('recipient-1'),
    points: 25,
  },
}

describe('createOutboxEventPublisher', () => {
  beforeEach(() => {
    enqueueOutboxEvent.mockClear()
    kickQueue.mockClear()
  })

  it('enqueues the envelope with flattened metadata for flat handlers', async () => {
    await createOutboxEventPublisher().publish(envelope)

    expect(enqueueOutboxEvent).toHaveBeenCalledTimes(1)
    expect(enqueueOutboxEvent).toHaveBeenCalledWith({
      eventType: 'recognition.published.v1',
      aggregateType: 'recognition',
      aggregateId: 'recognition-1',
      dedupeKey: 'recognition:recognition-1:published',
      payload: {
        recognitionId: 'recognition-1',
        senderUserId: 'sender-1',
        recipientUserId: 'recipient-1',
        points: 25,
        eventId: 'event-1',
        workspaceId: 'workspace-1',
        occurredAt: '2026-10-01T12:00:00.000Z',
      },
    })
  })

  it('starts processing the queue once the event is stored', async () => {
    await createOutboxEventPublisher().publish(envelope)

    expect(kickQueue).toHaveBeenCalledTimes(1)
    expect(enqueueOutboxEvent.mock.invocationCallOrder[0]).toBeLessThan(kickQueue.mock.invocationCallOrder[0]!)
  })
})
