import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  jsonb,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { scheduledEventStatusEnum } from './enums'

export const scheduledEvents = pgTable(
  'scheduled_events',
  {
    id: uuid().primaryKey().defaultRandom(),
    type: varchar({ length: 100 }).notNull(),
    dedupeKey: varchar('dedupe_key', { length: 255 }),
    payload: jsonb().$type<Record<string, string | number | boolean | null>>().default({}),
    runAt: timestamp('run_at').notNull(),
    status: scheduledEventStatusEnum().notNull().default('pending'),
    attempts: integer().notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    lastError: text('last_error'),
    leaseUntil: timestamp('lease_until'),
    lastStartedAt: timestamp('last_started_at'),
    createdAt: timestamp('created_at').defaultNow(),
    completedAt: timestamp('completed_at'),
  },
  (t) => [
    index('idx_scheduled_events_poll').on(t.status, t.runAt),
    index('idx_scheduled_events_type').on(t.type),
    index('idx_scheduled_events_lease').on(t.status, t.leaseUntil),
    uniqueIndex('uq_scheduled_events_type_dedupe').on(t.type, t.dedupeKey),
  ],
)
