import {
  pgTable,
  uuid,
  varchar,
  timestamp,
  text,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core'
import { outboxEvents } from './outbox-events'

/**
 * Per-consumer processing ledger for the outbox. One row records that a given
 * consumer handled a given outbox event. The unique (event, consumer) index
 * makes replay idempotent per consumer and lets future fan-out add consumers
 * without reprocessing history.
 */
export const outboxConsumers = pgTable(
  'outbox_consumers',
  {
    id: uuid().primaryKey().defaultRandom(),
    outboxEventId: uuid('outbox_event_id')
      .notNull()
      .references(() => outboxEvents.id, { onDelete: 'cascade' }),
    consumer: varchar({ length: 150 }).notNull(),
    status: varchar({ length: 20 }).notNull().default('completed'),
    error: text(),
    processedAt: timestamp('processed_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('uq_outbox_consumers_event_consumer').on(t.outboxEventId, t.consumer),
    index('idx_outbox_consumers_consumer').on(t.consumer),
  ],
)
