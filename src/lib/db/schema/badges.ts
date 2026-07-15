import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import {
  badgeCategoryEnum,
  streakTypeEnum,
  leaderboardMetricEnum,
  leaderboardVisibilityEnum,
  leaderboardResetPeriodEnum,
} from './enums'
import { workspaces, workspaceMembers } from './workspaces'
import { nods } from './nods'

// ── Badge Definitions ──────────────────────────────────────────────

export const badgeDefinitions = pgTable(
  'badge_definitions',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 100 }).notNull(),
    description: text(),
    emoji: varchar({ length: 10 }),
    iconUrl: varchar('icon_url', { length: 500 }),
    category: badgeCategoryEnum().notNull(),
    triggerRule: jsonb('trigger_rule').$type<{ type: string; threshold: number; valueId?: string } | null>(),
    bonusPoints: integer('bonus_points').default(0),
    isActive: boolean('is_active').default(true),
    isDefault: boolean('is_default').default(false),
    displayOrder: integer('display_order').default(0),
    retiredAt: timestamp('retired_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_badge_defs_workspace').on(t.workspaceId),
    index('idx_badge_defs_category').on(t.category),
    unique('uq_badge_def_name').on(t.workspaceId, t.name),
  ],
)

// ── Member Badges (awards) ─────────────────────────────────────────

export const memberBadges = pgTable(
  'member_badges',
  {
    id: uuid().primaryKey().defaultRandom(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    badgeDefinitionId: uuid('badge_definition_id')
      .notNull()
      .references(() => badgeDefinitions.id, { onDelete: 'restrict' }),
    earnedAt: timestamp('earned_at').defaultNow(),
    awardedByMemberId: uuid('awarded_by_member_id')
      .references(() => workspaceMembers.id, { onDelete: 'set null' }),
    feedPostId: uuid('feed_post_id')
      .references(() => nods.id, { onDelete: 'set null' }),
    note: text(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_member_badge').on(t.memberId, t.badgeDefinitionId),
    index('idx_member_badges_member').on(t.memberId),
    index('idx_member_badges_definition').on(t.badgeDefinitionId),
    index('idx_member_badges_earned').on(t.earnedAt),
  ],
)

// ── Streak Records ─────────────────────────────────────────────────

export const streakRecords = pgTable(
  'streak_records',
  {
    id: uuid().primaryKey().defaultRandom(),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    streakType: streakTypeEnum('streak_type').notNull(),
    currentStreak: integer('current_streak').default(0),
    longestStreak: integer('longest_streak').default(0),
    lastActivityDate: date('last_activity_date'),
    streakStartDate: date('streak_start_date'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_streak_member_type').on(t.memberId, t.streakType),
    index('idx_streak_records_member').on(t.memberId),
    index('idx_streak_records_current').on(t.currentStreak),
  ],
)

// ── Member Levels ──────────────────────────────────────────────────

export const memberLevels = pgTable(
  'member_levels',
  {
    id: uuid().primaryKey().defaultRandom(),
    memberId: uuid('member_id')
      .notNull()
      .unique()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    level: integer().default(1),
    levelName: varchar('level_name', { length: 50 }).default('Newcomer'),
    totalPointsEarned: integer('total_points_earned').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_member_levels_level').on(t.level),
  ],
)

// ── Level Definitions (workspace-configurable thresholds) ──────────

export const levelDefinitions = pgTable(
  'level_definitions',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    level: integer().notNull(),
    name: varchar({ length: 50 }).notNull(),
    minPoints: integer('min_points').notNull(),
    emoji: varchar({ length: 10 }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_level_def_workspace_level').on(t.workspaceId, t.level),
    index('idx_level_defs_workspace').on(t.workspaceId),
  ],
)

// ── Leaderboard Config ─────────────────────────────────────────────

export const leaderboardConfigs = pgTable(
  'leaderboard_configs',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    metricType: leaderboardMetricEnum('metric_type').notNull(),
    visibility: leaderboardVisibilityEnum().default('all'),
    resetPeriod: leaderboardResetPeriodEnum('reset_period').default('monthly'),
    lastResetAt: timestamp('last_reset_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_leaderboard_config').on(t.workspaceId, t.metricType),
    index('idx_leaderboard_configs_workspace').on(t.workspaceId),
  ],
)
