import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { users } from './users'

/**
 * Notification intent and delivery boundary (Phase 5).
 *
 * An intent is the durable "we mean to notify this user" record created from a
 * domain event. The delivery worker claims pending intents with a lease, runs the
 * channel, records an attempt, and transitions the intent. The `(channel,
 * dedupe_key)` unique index makes intent creation idempotent so replaying a
 * domain event never produces a duplicate message.
 */
export const notificationIntents = pgTable(
  'notification_intents',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id'),
    recipientUserId: uuid('recipient_user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    channel: varchar({ length: 20 }).notNull().default('in_app'),
    template: varchar({ length: 100 }).notNull(),
    title: varchar({ length: 255 }).notNull(),
    body: text(),
    data: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    dedupeKey: varchar('dedupe_key', { length: 255 }),
    status: varchar({ length: 20 }).notNull().default('pending'),
    attempts: integer().notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    availableAt: timestamp('available_at').notNull().defaultNow(),
    leaseUntil: timestamp('lease_until'),
    lastError: text('last_error'),
    providerMessageId: varchar('provider_message_id', { length: 255 }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
    deliveredAt: timestamp('delivered_at'),
  },
  (t) => [
    uniqueIndex('uq_notification_intent_dedupe').on(t.channel, t.dedupeKey),
    index('idx_notification_intents_status').on(t.status, t.availableAt),
    index('idx_notification_intents_recipient').on(t.recipientUserId),
  ],
)

export const notificationDeliveryAttempts = pgTable(
  'notification_delivery_attempts',
  {
    id: uuid().primaryKey().defaultRandom(),
    intentId: uuid('intent_id')
      .notNull()
      .references(() => notificationIntents.id, { onDelete: 'cascade' }),
    attempt: integer().notNull(),
    status: varchar({ length: 20 }).notNull(),
    providerMessageId: varchar('provider_message_id', { length: 255 }),
    error: text(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('idx_notification_attempts_intent').on(t.intentId),
  ],
)
