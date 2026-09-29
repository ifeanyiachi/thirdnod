import {
  pgTable,
  uuid,
  varchar,
  jsonb,
  timestamp,
  integer,
  text,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { outboxEventStatusEnum } from './enums'

export type OutboxPayload = Record<
  string,
  string | number | boolean | null | Record<string, unknown> | unknown[]
>

export const outboxEvents = pgTable(
  'outbox_events',
  {
    id: uuid().primaryKey().defaultRandom(),
    eventType: varchar('event_type', { length: 150 }).notNull(),
    aggregateType: varchar('aggregate_type', { length: 100 }),
    aggregateId: varchar('aggregate_id', { length: 255 }),
    dedupeKey: varchar('dedupe_key', { length: 255 }),
    payload: jsonb().$type<OutboxPayload>().notNull().default({}),
    status: outboxEventStatusEnum().notNull().default('pending'),
    attempts: integer().notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(5),
    availableAt: timestamp('available_at').notNull().defaultNow(),
    leaseUntil: timestamp('lease_until'),
    lastStartedAt: timestamp('last_started_at'),
    lastError: text('last_error'),
    processedAt: timestamp('processed_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('idx_outbox_events_poll').on(t.status, t.availableAt),
    index('idx_outbox_events_lease').on(t.status, t.leaseUntil),
    uniqueIndex('uq_outbox_events_type_dedupe').on(t.eventType, t.dedupeKey),
  ],
)
