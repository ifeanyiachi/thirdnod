import { assertVersionedEventEnvelope, createEventEnvelope } from '../../shared/events'
import { AppError } from '../../shared/errors'
import { validatePublishedRecognition } from '../domain/recognition'
import type {
  RecognitionApplication,
  RecognitionApplicationDependencies,
  CreatePublishedRecognitionCommand,
} from './contracts'

export function createRecognitionApplication(
  dependencies: RecognitionApplicationDependencies,
): RecognitionApplication {
  return {
    async createPublished(command: CreatePublishedRecognitionCommand) {
      if (!command.actor.memberId) {
        throw new AppError('FORBIDDEN', 'Recognition requires workspace membership')
      }
      if (command.actor.workspaceId && command.actor.workspaceId !== command.workspaceId) {
        throw new AppError('FORBIDDEN', 'Recognition workspace does not match the active workspace')
      }

      validatePublishedRecognition({
        senderId: command.actor.userId,
        recipientUserId: command.recipientUserId,
        message: command.message,
        summary: command.summary,
        points: command.points,
      })

      const created = await dependencies.repository.createPublished({
        ...command,
        occurredAt: dependencies.now(),
      })

      const event = createEventEnvelope(
          {
            eventType: 'recognition.published.v1',
            producer: 'recognition',
            aggregateType: 'recognition',
            aggregateId: created.id,
            workspaceId: command.workspaceId,
            dedupeKey: `recognition:${created.id}:published`,
            payload: {
              recognitionId: created.id,
              senderUserId: command.actor.userId,
              recipientUserId: created.recipientUserId,
              points: command.points,
            },
          },
          {
            nextEventId: dependencies.nextEventId,
            now: dependencies.now,
          },
        )
      assertVersionedEventEnvelope(event)
      await dependencies.events.publish(event)

      // Points ledger transfer is a recognition-owned command; emit a durable,
      // replayable event after commit so downstream consumers (analytics,
      // leaderboards) never read the ledger tables directly.
      if (created.pointsTransferred && command.actor.memberId) {
        const pointsEvent = createEventEnvelope(
          {
            eventType: 'points.transferred.v1',
            producer: 'recognition',
            aggregateType: 'points',
            aggregateId: created.id,
            workspaceId: command.workspaceId,
            dedupeKey: `points:${created.id}:transferred`,
            payload: {
              transferId: `${created.id}:points`,
              fromMemberId: command.actor.memberId,
              toMemberId: created.recipientMemberId,
              points: command.points,
            },
          },
          {
            nextEventId: dependencies.nextEventId,
            now: dependencies.now,
          },
        )
        assertVersionedEventEnvelope(pointsEvent)
        await dependencies.events.publish(pointsEvent)
      }

      return created
    },

    async getPublished(input) {
      const details = await dependencies.repository.getPublishedById(input)
      if (!details) throw new AppError('NOT_FOUND', 'Nod not found')
      return details
    },
  }
}
