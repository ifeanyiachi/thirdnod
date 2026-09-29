import {
  pgTable,
  uuid,
  varchar,
  jsonb,
  timestamp,
  index,
  unique,
  integer,
} from 'drizzle-orm/pg-core'
import { users } from './users'
import { workspaces } from './workspaces'

export const apiIdempotencyKeys = pgTable(
  'api_idempotency_keys',
  {
    id: uuid().primaryKey().defaultRandom(),
    scope: varchar({ length: 160 }).notNull(),
    key: varchar({ length: 255 }).notNull(),
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    statusCode: integer('status_code'),
    responseBody: jsonb('response_body'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
  },
  (t) => [
    unique('uq_api_idempotency_scope_key').on(t.scope, t.key),
    index('idx_api_idempotency_expires').on(t.expiresAt),
  ],
)

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid().primaryKey().defaultRandom(),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    workspaceId: uuid('workspace_id').references(() => workspaces.id, { onDelete: 'set null' }),
    action: varchar({ length: 120 }).notNull(),
    resourceType: varchar('resource_type', { length: 80 }).notNull(),
    resourceId: varchar('resource_id', { length: 255 }),
    requestId: varchar('request_id', { length: 120 }),
    metadata: jsonb().$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('idx_audit_logs_workspace_created').on(t.workspaceId, t.createdAt),
    index('idx_audit_logs_actor_created').on(t.actorUserId, t.createdAt),
    index('idx_audit_logs_resource').on(t.resourceType, t.resourceId),
  ],
)
