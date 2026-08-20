import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  varchar,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { giftBudgetPeriodEnum } from './enums'
import { workspaces, workspaceMembers } from './workspaces'
import { nods } from './nods'

export const workspaceBonusSettings = pgTable(
  'workspace_bonus_settings',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    enabled: boolean().default(false).notNull(),
    defaultManagerBudget: integer('default_manager_budget').default(500).notNull(),
    budgetPeriod: giftBudgetPeriodEnum('budget_period').default('monthly').notNull(),
    maxPerBonus: integer('max_per_bonus').default(200).notNull(),
    minPerBonus: integer('min_per_bonus').default(10).notNull(),
    requireReason: boolean('require_reason').default(true).notNull(),
    autoApproveThreshold: integer('auto_approve_threshold'),
    showAmountInFeed: boolean('show_amount_in_feed').default(true).notNull(),
    rolloverEnabled: boolean('rollover_enabled').default(false).notNull(),
    rolloverPercentage: integer('rollover_percentage').default(50).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [unique('uq_bonus_settings_workspace').on(t.workspaceId)],
)

export const managerBonusBudgets = pgTable(
  'manager_bonus_budgets',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    budgetAllocated: integer('budget_allocated').default(0).notNull(),
    budgetUsed: integer('budget_used').default(0).notNull(),
    periodStart: timestamp('period_start').notNull(),
    periodEnd: timestamp('period_end').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_manager_spot_budget_period').on(
      t.workspaceId,
      t.memberId,
      t.periodStart,
    ),
    index('idx_manager_spot_budget_workspace').on(t.workspaceId),
    index('idx_manager_spot_budget_member').on(t.memberId),
  ],
)

export const bonuses = pgTable(
  'bonuses',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    nodId: uuid('nod_id').references(() => nods.id, { onDelete: 'set null' }),
    senderMemberId: uuid('sender_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    recipientMemberId: uuid('recipient_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    points: integer().notNull(),
    reason: text(),
    approvalStatus: varchar('approval_status', { length: 20 })
      .default('approved')
      .notNull(),
    approvedByMemberId: uuid('approved_by_member_id').references(
      () => workspaceMembers.id,
    ),
    approvalDecidedAt: timestamp('approval_decided_at'),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_bonuses_workspace').on(t.workspaceId),
    index('idx_bonuses_sender').on(t.senderMemberId),
    index('idx_bonuses_recipient').on(t.recipientMemberId),
    index('idx_bonuses_approval').on(t.approvalStatus),
  ],
)

export const bonusTemplates = pgTable(
  'bonus_templates',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    label: varchar({ length: 100 }).notNull(),
    reason: text().notNull(),
    suggestedPoints: integer('suggested_points'),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [index('idx_bonus_templates_workspace').on(t.workspaceId)],
)

export const bonusBudgetDelegations = pgTable(
  'bonus_budget_delegations',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    fromMemberId: uuid('from_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    toMemberId: uuid('to_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    points: integer().notNull(),
    periodStart: timestamp('period_start').notNull(),
    periodEnd: timestamp('period_end').notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_bonus_delegations_workspace').on(t.workspaceId),
    index('idx_bonus_delegations_from').on(t.fromMemberId),
    index('idx_bonus_delegations_to').on(t.toMemberId),
  ],
)
