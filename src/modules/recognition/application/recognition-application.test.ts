import { describe, expect, it, vi } from 'vitest'
import { asEventId, asMemberId, asRecognitionId, asUserId, asWorkspaceId } from '../../shared/ids'
import type { EventEnvelope, EventPublisher } from '../../shared'
import type {
  CreatedRecognition,
  RecognitionRepository,
} from './contracts'
import { createRecognitionApplication } from './recognition-application'

const actor = {
  userId: asUserId('sender-1'),
  sessionId: 'session-1',
  workspaceId: asWorkspaceId('workspace-1'),
  memberId: asMemberId('member-1'),
  effectiveRole: 'member' as const,
}

const created: CreatedRecognition = {
  id: asRecognitionId('recognition-1'),
  slug: 'thank-you',
  recipientUserId: asUserId('recipient-1'),
  recipientMemberId: asMemberId('member-2'),
  recipientEmail: 'recipient@example.com',
  recipientName: 'Recipient',
  senderName: 'Sender',
  status: 'published',
  pointsTransferred: true,
}

function setup(createdOverrides: Partial<CreatedRecognition> = {}) {
  const repository: RecognitionRepository = {
    createPublished: vi.fn(async () => ({ ...created, ...createdOverrides })),
    getPublishedById: vi.fn(async () => null),
  }
  const published: EventEnvelope<unknown>[] = []
  const events: EventPublisher = {
    publish: vi.fn(async (event) => {
      published.push(event)
    }),
  }
  const application = createRecognitionApplication({
    repository,
    now: () => new Date('2026-09-28T12:00:00.000Z'),
    nextEventId: () => asEventId('event-1'),
    events,
  })
  return { application, repository, published }
}

describe('recognition application', () => {
  it('creates a published recognition without a database or framework request', async () => {
    const { application, repository, published } = setup()

    const result = await application.createPublished({
      actor,
      workspaceId: asWorkspaceId('workspace-1'),
      recognitionMode: 'points',
      recipientUserId: asUserId('recipient-1'),
      message: 'Thank you for helping the team.',
      summary: 'Thank you',
      points: 25,
    })

    expect(result).toEqual(created)
    expect(repository.createPublished).toHaveBeenCalledWith(
      expect.objectContaining({ occurredAt: new Date('2026-09-28T12:00:00.000Z') }),
    )
    expect(published[0]).toMatchObject({
      eventId: asEventId('event-1'),
      eventType: 'recognition.published.v1',
      eventVersion: 1,
      aggregateId: 'recognition-1',
      dedupeKey: 'recognition:recognition-1:published',
    })
  })

  it('publishes a durable points.transferred.v1 after commit when points move', async () => {
    const { application, published } = setup({ pointsTransferred: true })

    await application.createPublished({
      actor,
      workspaceId: asWorkspaceId('workspace-1'),
      recognitionMode: 'points',
      recipientUserId: asUserId('recipient-1'),
      message: 'Thank you for helping the team.',
      points: 25,
    })

    expect(published.map((event) => event.eventType)).toEqual([
      'recognition.published.v1',
      'points.transferred.v1',
    ])
    expect(published[1]).toMatchObject({
      eventType: 'points.transferred.v1',
      aggregateType: 'points',
      aggregateId: 'recognition-1',
      dedupeKey: 'points:recognition-1:transferred',
      payload: {
        transferId: 'recognition-1:points',
        fromMemberId: 'member-1',
        toMemberId: 'member-2',
        points: 25,
      },
    })
  })

  it('does not publish a points event when no points were transferred', async () => {
    const { application, published } = setup({ pointsTransferred: false })

    await application.createPublished({
      actor,
      workspaceId: asWorkspaceId('workspace-1'),
      recognitionMode: 'points',
      recipientUserId: asUserId('recipient-1'),
      message: 'Thanks, no points on this one.',
      points: 0,
    })

    expect(published.map((event) => event.eventType)).toEqual(['recognition.published.v1'])
  })

  it('rejects self-recognition before calling infrastructure', async () => {
    const { application, repository } = setup()

    await expect(
      application.createPublished({
        actor,
        workspaceId: asWorkspaceId('workspace-1'),
        recognitionMode: 'points',
        recipientUserId: actor.userId,
        message: 'This should fail.',
        points: 0,
      }),
    ).rejects.toMatchObject({
      code: 'VALIDATION',
      message: 'Cannot send a recognition to yourself',
    })
    expect(repository.createPublished).not.toHaveBeenCalled()
  })

  it('maps a missing recognition to a typed not-found error', async () => {
    const { application } = setup()

    await expect(
      application.getPublished({
        workspaceId: asWorkspaceId('workspace-1'),
        recognitionId: asRecognitionId('missing'),
      }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'Nod not found' })
  })
})
