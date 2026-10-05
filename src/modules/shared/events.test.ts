import { describe, expect, it } from 'vitest'
import {
  assertVersionedEventEnvelope,
  createEventEnvelope,
  isVersionedEventEnvelope,
} from './events'
import { asEventId, asRecognitionId, asUserId, asWorkspaceId } from './ids'

const dependencies = {
  nextEventId: () => asEventId('event-1'),
  now: () => new Date('2026-09-28T12:00:00.000Z'),
}

describe('versioned event contracts', () => {
  it('creates and validates a recognition event envelope', () => {
    const event = createEventEnvelope(
      {
        eventType: 'recognition.published.v1',
        producer: 'recognition',
        aggregateType: 'recognition',
        aggregateId: 'recognition-1',
        workspaceId: asWorkspaceId('workspace-1'),
        dedupeKey: 'recognition:recognition-1:published',
        payload: {
          recognitionId: asRecognitionId('recognition-1'),
          senderUserId: asUserId('sender-1'),
          recipientUserId: asUserId('recipient-1'),
          points: 25,
        },
      },
      dependencies,
    )

    expect(isVersionedEventEnvelope(event)).toBe(true)
    expect(() => assertVersionedEventEnvelope(event)).not.toThrow()
  })

  it('rejects an envelope that omits required metadata', () => {
    const invalid = {
      eventId: 'event-1',
      eventType: 'recognition.published.v1',
      eventVersion: 1,
      producer: 'recognition',
      aggregateType: 'recognition',
      aggregateId: 'recognition-1',
      workspaceId: null,
      occurredAt: new Date(),
      dedupeKey: '',
      payload: {},
    }

    expect(isVersionedEventEnvelope(invalid)).toBe(false)
    expect(() => assertVersionedEventEnvelope(invalid)).toThrow('Invalid versioned event envelope')
  })

  it('validates cache invalidation events as versioned contracts', () => {
    const event = createEventEnvelope(
      {
        eventType: 'cache.invalidated.v1',
        producer: 'platform',
        aggregateType: 'cache',
        aggregateId: 'workspace-1',
        workspaceId: null,
        dedupeKey: 'cache:workspace_settings:workspace-1:update-1',
        payload: {
          namespace: 'workspace_settings',
          key: 'workspace-1',
          reason: 'workspace.updated',
        },
      },
      dependencies,
    )

    expect(isVersionedEventEnvelope(event)).toBe(true)
  })
})
