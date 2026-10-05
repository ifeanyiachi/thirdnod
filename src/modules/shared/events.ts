import type { EventId, RecognitionId, UserId, WorkspaceId } from './ids'

/**
 * Event names are part of the module boundary. Keep this list deliberately
 * small: adding an event is a contract change, not an implementation detail.
 */
export type VersionedEventType =
  | 'recognition.published.v1'
  | 'points.transferred.v1'
  | 'payment.completed.v1'
  | 'notification.requested.v1'
  | 'notification.delivered.v1'
  | 'analytics.refresh.requested.v1'
  | 'cache.invalidated.v1'

export type VersionedEventPayloads = {
  'recognition.published.v1': {
    recognitionId: RecognitionId
    senderUserId: UserId
    recipientUserId: UserId
    points: number
  }
  'points.transferred.v1': {
    transferId: string
    fromMemberId: string
    toMemberId: string
    points: number
  }
  'payment.completed.v1': {
    paymentId: string
    orderId: string
    providerReference: string
    amountMinor: number
    currency: string
  }
  'notification.requested.v1': {
    notificationId: string
    recipientUserId: UserId
    template: string
  }
  'notification.delivered.v1': {
    notificationId: string
    providerMessageId: string
    channel: string
  }
  'analytics.refresh.requested.v1': {
    from: string
    to: string
    workspaceId?: WorkspaceId
  }
  'cache.invalidated.v1': {
    namespace: 'catalog' | 'workspace_settings' | 'public_wall' | 'public_profile' | 'analytics'
    key?: string
    reason: string
  }
}

export type EventEnvelope<TPayload> = {
  eventId: EventId
  eventType: string
  eventVersion: 1
  producer: string
  aggregateType: string
  aggregateId: string
  workspaceId: WorkspaceId | null
  occurredAt: Date
  dedupeKey: string
  payload: TPayload
}

export type VersionedEventEnvelope<TType extends VersionedEventType = VersionedEventType> =
  EventEnvelope<VersionedEventPayloads[TType]> & { eventType: TType }

const knownEventTypes = new Set<VersionedEventType>([
  'recognition.published.v1',
  'points.transferred.v1',
  'payment.completed.v1',
  'notification.requested.v1',
  'notification.delivered.v1',
  'analytics.refresh.requested.v1',
  'cache.invalidated.v1',
])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasNonEmptyString(value: Record<string, unknown>, key: string) {
  return typeof value[key] === 'string' && value[key].trim().length > 0
}

function hasNumber(value: Record<string, unknown>, key: string) {
  return typeof value[key] === 'number' && Number.isFinite(value[key])
}

/**
 * Runtime validation for the stable event envelope. This is intentionally
 * dependency-free so workers and application tests can use it without a web
 * framework, database, or provider SDK.
 */
export function isVersionedEventEnvelope(value: unknown): value is VersionedEventEnvelope {
  if (!isRecord(value)) return false
  if (!hasNonEmptyString(value, 'eventId')) return false
  if (!hasNonEmptyString(value, 'eventType') || !knownEventTypes.has(value.eventType as VersionedEventType)) return false
  if (value.eventVersion !== 1 || !hasNonEmptyString(value, 'producer')) return false
  if (!hasNonEmptyString(value, 'aggregateType') || !hasNonEmptyString(value, 'aggregateId')) return false
  if (!(value.workspaceId === null || typeof value.workspaceId === 'string')) return false
  if (!(value.occurredAt instanceof Date) || Number.isNaN(value.occurredAt.getTime())) return false
  if (!hasNonEmptyString(value, 'dedupeKey') || !isRecord(value.payload)) return false

  const payload = value.payload
  switch (value.eventType) {
    case 'recognition.published.v1':
      return hasNonEmptyString(payload, 'recognitionId') &&
        hasNonEmptyString(payload, 'senderUserId') &&
        hasNonEmptyString(payload, 'recipientUserId') &&
        hasNumber(payload, 'points')
    case 'points.transferred.v1':
      return hasNonEmptyString(payload, 'transferId') &&
        hasNonEmptyString(payload, 'fromMemberId') &&
        hasNonEmptyString(payload, 'toMemberId') &&
        hasNumber(payload, 'points')
    case 'payment.completed.v1':
      return hasNonEmptyString(payload, 'paymentId') &&
        hasNonEmptyString(payload, 'orderId') &&
        hasNonEmptyString(payload, 'providerReference') &&
        hasNumber(payload, 'amountMinor') &&
        hasNonEmptyString(payload, 'currency')
    case 'notification.requested.v1':
      return hasNonEmptyString(payload, 'notificationId') &&
        hasNonEmptyString(payload, 'recipientUserId') &&
        hasNonEmptyString(payload, 'template')
    case 'notification.delivered.v1':
      return hasNonEmptyString(payload, 'notificationId') &&
        hasNonEmptyString(payload, 'providerMessageId') &&
        hasNonEmptyString(payload, 'channel')
    case 'analytics.refresh.requested.v1':
      return hasNonEmptyString(payload, 'from') && hasNonEmptyString(payload, 'to') &&
        (payload.workspaceId === undefined || hasNonEmptyString(payload, 'workspaceId'))
    case 'cache.invalidated.v1':
      return hasNonEmptyString(payload, 'namespace') &&
        typeof payload.namespace === 'string' &&
        ['catalog', 'workspace_settings', 'public_wall', 'public_profile', 'analytics'].includes(payload.namespace) &&
        hasNonEmptyString(payload, 'reason') &&
        (payload.key === undefined || hasNonEmptyString(payload, 'key'))
  }

  return false
}

export function assertVersionedEventEnvelope(value: unknown): asserts value is VersionedEventEnvelope {
  if (!isVersionedEventEnvelope(value)) {
    throw new Error('Invalid versioned event envelope')
  }
}

export type EventFactoryDependencies = {
  nextEventId(): EventId
  now(): Date
}

export function createEventEnvelope<TPayload>(
  input: Omit<EventEnvelope<TPayload>, 'eventId' | 'eventVersion' | 'occurredAt'> &
    Partial<Pick<EventEnvelope<TPayload>, 'occurredAt'>>,
  dependencies: EventFactoryDependencies,
): EventEnvelope<TPayload> {
  return {
    ...input,
    eventId: dependencies.nextEventId(),
    eventVersion: 1,
    occurredAt: input.occurredAt ?? dependencies.now(),
  }
}
