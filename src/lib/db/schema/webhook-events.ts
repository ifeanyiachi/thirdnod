import {
  pgTable,
  uuid,
  varchar,
  jsonb,
  timestamp,
  unique,
  index,
} from 'drizzle-orm/pg-core'

export const webhookEvents = pgTable(
  'webhook_events',
  {
    id: uuid().primaryKey().defaultRandom(),
    provider: varchar({ length: 50 }).notNull(),
    externalEventId: varchar('external_event_id', { length: 255 }).notNull(),
    eventType: varchar('event_type', { length: 100 }).notNull(),
    payload: jsonb().notNull(),
    processedAt: timestamp('processed_at'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    unique('uq_webhook_event_provider_external').on(
      t.provider,
      t.externalEventId,
    ),
    index('idx_webhook_events_created').on(t.createdAt),
    index('idx_webhook_events_processed').on(t.processedAt),
  ],
)
