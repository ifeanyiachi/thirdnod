import type { EventId } from '../../shared/ids'
import type { EventPublisher } from '../../shared/ports'
import type {
  DeliveryTransition,
  NotificationChannelName,
} from '../domain/notification-delivery'

export type CreateNotificationIntentInput = {
  workspaceId?: string | null
  recipientUserId: string
  channel?: NotificationChannelName
  template: string
  title: string
  body?: string | null
  data?: Record<string, unknown>
  /** Idempotency key; a repeated event with the same key creates no new intent. */
  dedupeKey?: string | null
  maxAttempts?: number
}

export type NotificationIntentRecord = {
  id: string
  workspaceId: string | null
  recipientUserId: string
  channel: NotificationChannelName
  template: string
  title: string
  body: string | null
  data: Record<string, unknown>
  attempts: number
  maxAttempts: number
}

export interface NotificationChannel {
  readonly name: NotificationChannelName
  deliver(intent: NotificationIntentRecord): Promise<{ providerMessageId: string }>
}

export type NotificationQueueMetrics = {
  queue: 'notification_intents'
  pending: number
  processing: number
  delivered: number
  deadLetter: number
  oldestPendingAt: Date | null
  oldestPendingAgeMs: number
}

export interface NotificationRepository {
  createIntent(input: CreateNotificationIntentInput): Promise<{ id: string; created: boolean }>
  claimDue(batchSize: number): Promise<NotificationIntentRecord[]>
  recoverAbandoned(): Promise<{ recovered: number; deadLettered: number }>
  applyTransition(input: {
    intentId: string
    attempt: number
    transition: DeliveryTransition
  }): Promise<void>
  getMetrics(): Promise<NotificationQueueMetrics>
}

export type NotificationDeliveryResult = {
  delivered: number
  failed: number
  deadLettered: number
  recovered: number
  metrics: NotificationQueueMetrics
}

export type NotificationApplication = {
  requestNotification(
    input: CreateNotificationIntentInput,
  ): Promise<{ id: string; created: boolean }>
  processDeliveries(batchSize?: number): Promise<NotificationDeliveryResult>
}

export type NotificationApplicationDependencies = {
  repository: NotificationRepository
  channels: NotificationChannel[]
  events: EventPublisher
  now: () => Date
  nextEventId: () => EventId
}
