import { and, eq, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { notificationDeliveryAttempts, notificationIntents } from '@/lib/db/schema'
import type { NotificationChannelName } from '../domain/notification-delivery'
import type {
  CreateNotificationIntentInput,
  NotificationIntentRecord,
  NotificationRepository,
} from '../application/contracts'

type NotificationDatabase = typeof db

function toRows(result: unknown): Record<string, unknown>[] {
  if (Array.isArray(result)) return result as Record<string, unknown>[]
  const rows = (result as { rows?: unknown }).rows
  return Array.isArray(rows) ? (rows as Record<string, unknown>[]) : []
}

function toRecord(row: Record<string, unknown>): NotificationIntentRecord {
  return {
    id: String(row.id),
    workspaceId: row.workspace_id ? String(row.workspace_id) : null,
    recipientUserId: String(row.recipient_user_id),
    channel: String(row.channel) as NotificationChannelName,
    template: String(row.template),
    title: String(row.title),
    body: row.body === null || row.body === undefined ? null : String(row.body),
    data: (row.data ?? {}) as Record<string, unknown>,
    attempts: Number(row.attempts),
    maxAttempts: Number(row.max_attempts),
  }
}

export function createDrizzleNotificationRepository(
  database: NotificationDatabase = db,
): NotificationRepository {
  return {
    async createIntent(input: CreateNotificationIntentInput) {
      const channel = input.channel ?? 'in_app'
      const [row] = await database
        .insert(notificationIntents)
        .values({
          workspaceId: input.workspaceId ?? null,
          recipientUserId: input.recipientUserId,
          channel,
          template: input.template,
          title: input.title,
          body: input.body ?? null,
          data: input.data ?? {},
          dedupeKey: input.dedupeKey ?? null,
          maxAttempts: input.maxAttempts ?? 5,
        })
        .onConflictDoNothing({
          target: [notificationIntents.channel, notificationIntents.dedupeKey],
        })
        .returning({ id: notificationIntents.id })

      if (row) return { id: row.id, created: true }

      // Conflict on (channel, dedupeKey): the intent already exists.
      if (!input.dedupeKey) throw new Error('Notification intent insert did not return an id')
      const [existing] = await database
        .select({ id: notificationIntents.id })
        .from(notificationIntents)
        .where(
          and(
            eq(notificationIntents.channel, channel),
            eq(notificationIntents.dedupeKey, input.dedupeKey),
          ),
        )
        .limit(1)
      if (!existing) throw new Error(`Notification intent ${channel}/${input.dedupeKey} was not created`)
      return { id: existing.id, created: false }
    },

    async recoverAbandoned() {
      const now = new Date()
      const recovered = await database
        .update(notificationIntents)
        .set({
          status: 'pending',
          leaseUntil: null,
          availableAt: now,
          lastError: sql`coalesce(${notificationIntents.lastError}, 'Notification worker lease expired')`,
        })
        .where(
          and(
            eq(notificationIntents.status, 'processing'),
            sql`${notificationIntents.leaseUntil} <= ${now}`,
            sql`${notificationIntents.attempts} < ${notificationIntents.maxAttempts}`,
          ),
        )
        .returning({ id: notificationIntents.id })

      const deadLettered = await database
        .update(notificationIntents)
        .set({
          status: 'dead_letter',
          leaseUntil: null,
          lastError: sql`coalesce(${notificationIntents.lastError}, 'Notification worker lease expired after maximum attempts')`,
        })
        .where(
          and(
            eq(notificationIntents.status, 'processing'),
            sql`${notificationIntents.leaseUntil} <= ${now}`,
            sql`${notificationIntents.attempts} >= ${notificationIntents.maxAttempts}`,
          ),
        )
        .returning({ id: notificationIntents.id })

      return { recovered: recovered.length, deadLettered: deadLettered.length }
    },

    async claimDue(batchSize: number) {
      const result = await database.execute(sql`
        WITH candidates AS (
          SELECT id
          FROM notification_intents
          WHERE status = 'pending'
            AND available_at <= now()
          ORDER BY available_at, id
          FOR UPDATE SKIP LOCKED
          LIMIT ${batchSize}
        )
        UPDATE notification_intents n
        SET
          status = 'processing',
          attempts = n.attempts + 1,
          lease_until = now() + interval '5 minutes',
          updated_at = now()
        FROM candidates
        WHERE n.id = candidates.id
        RETURNING n.id, n.workspace_id, n.recipient_user_id, n.channel, n.template,
          n.title, n.body, n.data, n.attempts, n.max_attempts
      `)
      return toRows(result).map(toRecord)
    },

    async applyTransition({ intentId, attempt, transition }) {
      await database.transaction(async (tx) => {
        await tx
          .update(notificationIntents)
          .set({
            status: transition.status,
            providerMessageId: transition.providerMessageId,
            lastError: transition.lastError,
            availableAt: transition.availableAt ?? sql`${notificationIntents.availableAt}`,
            deliveredAt: transition.deliveredAt,
            leaseUntil: null,
            updatedAt: new Date(),
          })
          .where(and(eq(notificationIntents.id, intentId), eq(notificationIntents.status, 'processing')))

        await tx.insert(notificationDeliveryAttempts).values({
          intentId,
          attempt,
          status: transition.attemptStatus,
          providerMessageId: transition.providerMessageId,
          error: transition.lastError,
        })
      })
    },

    async getMetrics() {
      const [row] = await database
        .select({
          pending: sql<number>`count(*) filter (where ${notificationIntents.status} = 'pending')::int`,
          processing: sql<number>`count(*) filter (where ${notificationIntents.status} = 'processing')::int`,
          delivered: sql<number>`count(*) filter (where ${notificationIntents.status} = 'delivered')::int`,
          deadLetter: sql<number>`count(*) filter (where ${notificationIntents.status} = 'dead_letter')::int`,
          oldestPendingAt: sql<Date | null>`min(${notificationIntents.availableAt}) filter (where ${notificationIntents.status} = 'pending')`,
        })
        .from(notificationIntents)

      const oldestPendingAt = row?.oldestPendingAt ? new Date(row.oldestPendingAt) : null
      return {
        queue: 'notification_intents' as const,
        pending: Number(row?.pending ?? 0),
        processing: Number(row?.processing ?? 0),
        delivered: Number(row?.delivered ?? 0),
        deadLetter: Number(row?.deadLetter ?? 0),
        oldestPendingAt,
        oldestPendingAgeMs: oldestPendingAt ? Math.max(0, Date.now() - oldestPendingAt.getTime()) : 0,
      }
    },
  }
}
