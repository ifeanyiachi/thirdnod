import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core'

export const operationalMetricSamples = pgTable(
  'operational_metric_samples',
  {
    id: uuid().primaryKey().defaultRandom(),
    module: varchar({ length: 40 }).notNull(),
    metric: varchar({ length: 100 }).notNull(),
    value: integer().notNull(),
    unit: varchar({ length: 20 }).notNull().default('count'),
    success: boolean().notNull().default(true),
    metadata: jsonb().$type<Record<string, unknown>>().notNull().default({}),
    recordedAt: timestamp('recorded_at').notNull().defaultNow(),
  },
  (t) => [
    index('idx_operational_metrics_lookup').on(t.module, t.metric, t.recordedAt),
    index('idx_operational_metrics_recorded').on(t.recordedAt),
  ],
)
