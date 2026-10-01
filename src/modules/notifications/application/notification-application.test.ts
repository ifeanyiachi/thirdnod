import { describe, expect, it, vi } from 'vitest'
import { asEventId } from '../../shared/ids'
import type { EventEnvelope, EventPublisher } from '../../shared'
import type {
  NotificationChannel,
  NotificationIntentRecord,
  NotificationQueueMetrics,
  NotificationRepository,
} from './contracts'
import { createNotificationApplication } from './notification-application'

const emptyMetrics: NotificationQueueMetrics = {
  queue: 'notification_intents',
  pending: 0,
  processing: 0,
  delivered: 0,
  deadLetter: 0,
  oldestPendingAt: null,
  oldestPendingAgeMs: 0,
}

function intent(overrides: Partial<NotificationIntentRecord> = {}): NotificationIntentRecord {
  return {
    id: 'intent-1',
    workspaceId: 'workspace-1',
    recipientUserId: 'user-1',
    channel: 'in_app',
    template: 'nod_received',
    title: 'You got a nod',
    body: null,
    data: {},
    attempts: 1,
    maxAttempts: 5,
    ...overrides,
  }
}

function setup(options: {
  due?: NotificationIntentRecord[]
  channel?: NotificationChannel
} = {}) {
  const applied: { intentId: string; attempt: number; status: string }[] = []
  const repository: NotificationRepository = {
    createIntent: vi.fn(async () => ({ id: 'intent-1', created: true })),
    claimDue: vi.fn(async () => options.due ?? []),
    recoverAbandoned: vi.fn(async () => ({ recovered: 0, deadLettered: 0 })),
    applyTransition: vi.fn(async ({ intentId, attempt, transition }) => {
      applied.push({ intentId, attempt, status: transition.status })
    }),
    getMetrics: vi.fn(async () => emptyMetrics),
  }
  const published: EventEnvelope<unknown>[] = []
  const events: EventPublisher = { publish: vi.fn(async (event) => { published.push(event) }) }
  const channel: NotificationChannel = options.channel ?? {
    name: 'in_app',
    deliver: vi.fn(async () => ({ providerMessageId: 'msg-1' })),
  }
  const application = createNotificationApplication({
    repository,
    channels: [channel],
    events,
    now: () => new Date('2026-10-01T12:00:00.000Z'),
    nextEventId: () => asEventId('event-1'),
  })
  return { application, repository, published, applied, channel }
}

describe('notification application', () => {
  it('creates an intent idempotently', async () => {
    const { application, repository } = setup()
    const result = await application.requestNotification({
      recipientUserId: 'user-1',
      template: 'nod_received',
      title: 'You got a nod',
      dedupeKey: 'notification-requested:n-1',
    })
    expect(result).toEqual({ id: 'intent-1', created: true })
    expect(repository.createIntent).toHaveBeenCalledWith(
      expect.objectContaining({ dedupeKey: 'notification-requested:n-1' }),
    )
  })

  it('delivers a due intent and publishes notification.delivered.v1', async () => {
    const { application, applied, published, channel } = setup({ due: [intent()] })

    const result = await application.processDeliveries()

    expect(channel.deliver).toHaveBeenCalledTimes(1)
    expect(result.delivered).toBe(1)
    expect(applied).toEqual([{ intentId: 'intent-1', attempt: 1, status: 'delivered' }])
    expect(published[0]).toMatchObject({
      eventType: 'notification.delivered.v1',
      dedupeKey: 'notification:intent-1:delivered',
      payload: { notificationId: 'intent-1', providerMessageId: 'msg-1', channel: 'in_app' },
    })
  })

  it('retries a failing channel without publishing a delivered event', async () => {
    const failingChannel: NotificationChannel = {
      name: 'in_app',
      deliver: vi.fn(async () => { throw new Error('provider down') }),
    }
    const { application, applied, published } = setup({ due: [intent({ attempts: 2 })], channel: failingChannel })

    const result = await application.processDeliveries()

    expect(result.delivered).toBe(0)
    expect(result.failed).toBe(1)
    expect(applied[0]).toMatchObject({ status: 'pending' })
    expect(published).toHaveLength(0)
  })

  it('dead-letters an intent whose channel is not registered', async () => {
    const { application, applied, channel } = setup({ due: [intent({ channel: 'email' })] })

    const result = await application.processDeliveries()

    expect(channel.deliver).not.toHaveBeenCalled()
    expect(result.deadLettered).toBe(1)
    expect(applied[0]).toMatchObject({ status: 'dead_letter' })
  })

  it('is a no-op when nothing is due (replay safety)', async () => {
    const { application, applied, published } = setup({ due: [] })
    const result = await application.processDeliveries()
    expect(result).toMatchObject({ delivered: 0, failed: 0 })
    expect(applied).toHaveLength(0)
    expect(published).toHaveLength(0)
  })
})
