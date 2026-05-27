import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  decimal,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import {
  workspaceRoleEnum,
  workspaceInviteStatusEnum,
} from './enums'
import { users } from './users'

export const workspaces = pgTable(
  'workspaces',
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 255 }).notNull(),
    slug: varchar({ length: 255 }).unique().notNull(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id),
    logoUrl: varchar('logo_url', { length: 500 }),
    description: text(),
    monthlyBudget: decimal('monthly_budget', { precision: 10, scale: 2 }),
    currencyCode: varchar('currency_code', { length: 3 }).default('NGN'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_workspaces_owner').on(t.ownerId),
    index('idx_workspaces_slug').on(t.slug),
  ],
)

export const workspaceMembers = pgTable(
  'workspace_members',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: workspaceRoleEnum().default('member'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_workspace_member').on(t.workspaceId, t.userId),
    index('idx_workspace_members_workspace').on(t.workspaceId),
    index('idx_workspace_members_user').on(t.userId),
  ],
)

export const workspaceInvitations = pgTable(
  'workspace_invitations',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    invitedByUserId: uuid('invited_by_user_id')
      .notNull()
      .references(() => users.id),
    email: varchar({ length: 255 }).notNull(),
    role: workspaceRoleEnum().default('member'),
    status: workspaceInviteStatusEnum().default('pending'),
    token: varchar({ length: 255 }).unique().notNull(),
    expiresAt: timestamp('expires_at').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_workspace_invitations_workspace').on(t.workspaceId),
    index('idx_workspace_invitations_email').on(t.email),
    index('idx_workspace_invitations_token').on(t.token),
    index('idx_workspace_invitations_status').on(t.status),
  ],
)

export const workspaceBudgetUsage = pgTable(
  'workspace_budget_usage',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    month: integer().notNull(),
    year: integer().notNull(),
    amountUsed: decimal('amount_used', { precision: 10, scale: 2 })
      .notNull()
      .default('0'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_budget_usage').on(t.workspaceId, t.userId, t.month, t.year),
    index('idx_budget_usage_workspace').on(t.workspaceId),
    index('idx_budget_usage_user').on(t.userId),
  ],
)
