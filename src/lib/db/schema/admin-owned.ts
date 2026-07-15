// Tables and enums owned by the admin repo (thirdnodadmin) that share this DB.
// Declared here so Drizzle Kit doesn't try to drop them during db:push.
import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  jsonb,
  index,
} from 'drizzle-orm/pg-core'

export const cronProviderEnum = pgEnum('cron_provider', [
  'cloudflare',
  'upstash',
  'manual',
])

export const cronRunStatusEnum = pgEnum('cron_run_status', [
  'success',
  'failure',
  'running',
])

export const cronJobs = pgTable(
  'cron_jobs',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 100 }).notNull(),
    slug: varchar({ length: 100 }).unique().notNull(),
    description: text(),
    endpoint: varchar({ length: 255 }).notNull(),
    schedule: varchar({ length: 100 }).notNull(),
    timezone: varchar({ length: 50 }).notNull().default('UTC'),
    provider: cronProviderEnum().notNull().default('manual'),
    isEnabled: boolean('is_enabled').notNull().default(true),
    isSystem: boolean('is_system').notNull().default(false),
    lastRunAt: timestamp('last_run_at'),
    lastRunStatus: cronRunStatusEnum('last_run_status'),
    lastRunDurationMs: integer('last_run_duration_ms'),
    lastRunError: text('last_run_error'),
    metadata: jsonb().$type<Record<string, string | number | boolean | null>>().default({}),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_cron_jobs_slug').on(t.slug),
    index('idx_cron_jobs_provider').on(t.provider),
    index('idx_cron_jobs_enabled').on(t.isEnabled),
  ],
)
