import {
  pgTable,
  uuid,
  date,
  integer,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { workspaces, workspaceMembers } from './workspaces'

export const workspaceDailyMetrics = pgTable(
  'workspace_daily_metrics',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    metricDate: date('metric_date').notNull(),
    nodsPublished: integer('nods_published').notNull().default(0),
    uniqueGivers: integer('unique_givers').notNull().default(0),
    uniqueReceivers: integer('unique_receivers').notNull().default(0),
    reactions: integer().notNull().default(0),
    comments: integer().notNull().default(0),
    votes: integer().notNull().default(0),
    pointsGiven: integer('points_given').notNull().default(0),
    pointsReceived: integer('points_received').notNull().default(0),
    activeMembers: integer('active_members').notNull().default(0),
    engagedMembers: integer('engaged_members').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uq_workspace_daily_metrics').on(t.workspaceId, t.metricDate),
    index('idx_workspace_daily_metrics_date').on(t.workspaceId, t.metricDate),
  ],
)

export const memberDailyMetrics = pgTable(
  'member_daily_metrics',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    metricDate: date('metric_date').notNull(),
    nodsSent: integer('nods_sent').notNull().default(0),
    nodsReceived: integer('nods_received').notNull().default(0),
    reactionsGiven: integer('reactions_given').notNull().default(0),
    commentsGiven: integer('comments_given').notNull().default(0),
    pointsGiven: integer('points_given').notNull().default(0),
    pointsReceived: integer('points_received').notNull().default(0),
    votesGiven: integer('votes_given').notNull().default(0),
    milestoneContributions: integer('milestone_contributions').notNull().default(0),
    nominationsSubmitted: integer('nominations_submitted').notNull().default(0),
    badgesEarned: integer('badges_earned').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uq_member_daily_metrics').on(t.memberId, t.metricDate),
    index('idx_member_daily_metrics_workspace_date').on(t.workspaceId, t.metricDate),
    index('idx_member_daily_metrics_member_date').on(t.memberId, t.metricDate),
  ],
)

export const departmentDailyMetrics = pgTable(
  'department_daily_metrics',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    departmentId: uuid('department_id').notNull(),
    metricDate: date('metric_date').notNull(),
    memberCount: integer('member_count').notNull().default(0),
    nodsSent: integer('nods_sent').notNull().default(0),
    nodsReceived: integer('nods_received').notNull().default(0),
    reactions: integer().notNull().default(0),
    comments: integer().notNull().default(0),
    votes: integer().notNull().default(0),
    pointsGiven: integer('points_given').notNull().default(0),
    pointsReceived: integer('points_received').notNull().default(0),
    engagedMembers: integer('engaged_members').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uq_department_daily_metrics').on(t.departmentId, t.metricDate),
    index('idx_department_daily_metrics_workspace_date').on(t.workspaceId, t.metricDate),
  ],
)

export const teamDailyMetrics = pgTable(
  'team_daily_metrics',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    teamId: uuid('team_id').notNull(),
    metricDate: date('metric_date').notNull(),
    memberCount: integer('member_count').notNull().default(0),
    nodsSent: integer('nods_sent').notNull().default(0),
    nodsReceived: integer('nods_received').notNull().default(0),
    reactions: integer().notNull().default(0),
    comments: integer().notNull().default(0),
    votes: integer().notNull().default(0),
    pointsGiven: integer('points_given').notNull().default(0),
    pointsReceived: integer('points_received').notNull().default(0),
    engagedMembers: integer('engaged_members').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uq_team_daily_metrics').on(t.teamId, t.metricDate),
    index('idx_team_daily_metrics_workspace_date').on(t.workspaceId, t.metricDate),
  ],
)
