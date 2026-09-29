import {
  integer,
  pgTable,
  timestamp,
  unique,
  varchar,
} from 'drizzle-orm/pg-core'

/**
 * Shared fixed-window counters. The counter is updated atomically by
 * `consumeRateLimit`, so limits remain consistent across server instances.
 */
export const rateLimitBuckets = pgTable(
  'rate_limit_buckets',
  {
    name: varchar({ length: 120 }).notNull(),
    key: varchar({ length: 255 }).notNull(),
    windowStartedAt: timestamp('window_started_at').notNull(),
    count: integer().notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    unique('uq_rate_limit_buckets_name_key').on(table.name, table.key),
  ],
)
