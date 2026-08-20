import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  decimal,
  date,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { departureTypeEnum, engagementTierEnum } from './enums'
import { workspaces } from './workspaces'
import { users } from './users'

export const memberDepartures = pgTable(
  'member_departures',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id').notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    departureType: departureTypeEnum('departure_type').notNull(),
    departureDate: date('departure_date').notNull(),
    reason: text(),
    departmentId: uuid('department_id'),
    departmentName: varchar('department_name', { length: 255 }),
    jobTitle: varchar('job_title', { length: 255 }),
    managerMemberId: uuid('manager_member_id'),
    employmentStartDate: date('employment_start_date'),
    tenureMonths: integer('tenure_months'),
    pointsEarnedLifetime: integer('points_earned_lifetime'),
    lastEngagementTier: engagementTierEnum('last_engagement_tier'),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    index('idx_member_departures_workspace_date').on(t.workspaceId, t.departureDate),
    index('idx_member_departures_workspace_type').on(t.workspaceId, t.departureType),
    index('idx_member_departures_workspace_dept').on(t.workspaceId, t.departmentId),
  ],
)

export const memberActivitySnapshots = pgTable(
  'member_activity_snapshots',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id').notNull(),
    weekStart: date('week_start').notNull(),
    nodsSent: integer('nods_sent').default(0),
    nodsReceived: integer('nods_received').default(0),
    reactionsGiven: integer('reactions_given').default(0),
    commentsGiven: integer('comments_given').default(0),
    pointsGiven: integer('points_given').default(0),
    pointsReceived: integer('points_received').default(0),
    votesGiven: integer('votes_given').default(0),
    milestoneContributions: integer('milestone_contributions').default(0),
    badgesEarned: integer('badges_earned').default(0),
    currentStreak: integer('current_streak').default(0),
    engagementScore: decimal('engagement_score', { precision: 5, scale: 2 }),
    engagementTier: engagementTierEnum('engagement_tier'),
    declineFlag: varchar('decline_flag', { length: 30 }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_member_activity_snapshot').on(t.memberId, t.weekStart),
    index('idx_activity_snapshots_workspace_week').on(t.workspaceId, t.weekStart),
    index('idx_activity_snapshots_member_week').on(t.memberId, t.weekStart),
  ],
)
