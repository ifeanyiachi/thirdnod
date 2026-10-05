import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { notifications } from '@/lib/db/schema'
import type { NotificationChannel, NotificationIntentRecord } from '../application/contracts'

type NotificationDatabase = typeof db

type NotificationType = (typeof notifications.$inferInsert)['type']

/**
 * In-app delivery channel. It writes to the existing `notifications` table and
 * tags the row with the originating intent id. Delivery is idempotent: a retry
 * (after a crash between insert and the status update) finds the existing row and
 * returns the same id instead of inserting a duplicate. The per-intent lease
 * guarantees only one worker delivers a given intent at a time, so the
 * check-then-insert cannot race itself.
 */
export function createInAppChannel(database: NotificationDatabase = db): NotificationChannel {
  return {
    name: 'in_app',
    async deliver(intent: NotificationIntentRecord) {
      const existing = await database
        .select({ id: notifications.id })
        .from(notifications)
        .where(sql`${notifications.data}->>'intentId' = ${intent.id}`)
        .limit(1)

      if (existing[0]) return { providerMessageId: existing[0].id }

      const [row] = await database
        .insert(notifications)
        .values({
          userId: intent.recipientUserId,
          type: intent.template as NotificationType,
          title: intent.title,
          body: intent.body,
          data: { ...intent.data, intentId: intent.id },
        })
        .returning({ id: notifications.id })

      if (!row) throw new Error('In-app notification insert did not return an id')
      return { providerMessageId: row.id }
    },
  }
}
