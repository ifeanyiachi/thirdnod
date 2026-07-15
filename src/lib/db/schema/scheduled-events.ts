import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  integer,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'
import { scheduledEventStatusEnum } from './enums'

export const scheduledEvents = pgTable(
  'scheduled_events',
  {
    id: uuid().primaryKey().defaultRandom(),
    type: varchar({ length: 100 }).notNull(),
    payload: jsonb().$type<Record<string, string | number | boolean | null>>().default({}),
    runAt: timestamp('run_at').notNull(),
    status: scheduledEventStatusEnum().notNull().default('pending'),
    attempts: integer().notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    lastError: text('last_error'),
    createdAt: timestamp('created_at').defaultNow(),
    completedAt: timestamp('completed_at'),
  },
  (t) => [
    index('idx_scheduled_events_poll').on(t.status, t.runAt),
    index('idx_scheduled_events_type').on(t.type),
  ],
)
