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
  bigint,
} from 'drizzle-orm/pg-core'
import { sessions, users } from './users'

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

export const adminActionLogs = pgTable(
  'admin_action_logs',
  {
    id: uuid().primaryKey().defaultRandom(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => users.id),
    action: varchar({ length: 100 }).notNull(),
    targetType: varchar('target_type', { length: 50 }).notNull(),
    targetId: text('target_id'),
    details: jsonb().default({}),
    ipAddress: varchar('ip_address', { length: 45 }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_admin_logs_admin').on(t.adminId),
    index('idx_admin_logs_action').on(t.action),
    index('idx_admin_logs_target').on(t.targetType, t.targetId),
    index('idx_admin_logs_created').on(t.createdAt),
  ],
)

export const adminInternalNotes = pgTable(
  'admin_internal_notes',
  {
    id: uuid().primaryKey().defaultRandom(),
    adminId: uuid('admin_id')
      .notNull()
      .references(() => users.id),
    targetType: varchar('target_type', { length: 50 }).notNull(),
    targetId: uuid('target_id').notNull(),
    content: text().notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_admin_notes_admin').on(t.adminId),
    index('idx_admin_notes_target').on(t.targetType, t.targetId),
  ],
)

/** Only the admin panel reads this. `secret` is encrypted there. */
export const adminTwoFactor = pgTable('admin_two_factor', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  secret: text().notNull(),
  backupCodes: jsonb('backup_codes').$type<string[]>().notNull().default([]),
  lastUsedStep: bigint('last_used_step', { mode: 'number' }),
  confirmedAt: timestamp('confirmed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
})

export const adminSessionChecks = pgTable('admin_session_checks', {
  sessionId: uuid('session_id')
    .primaryKey()
    .references(() => sessions.id, { onDelete: 'cascade' }),
  signedInAt: timestamp('signed_in_at').defaultNow().notNull(),
  codeAt: timestamp('code_at').defaultNow().notNull(),
})
