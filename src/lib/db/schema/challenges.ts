import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import {
  challengeTypeEnum,
  challengeStatusEnum,
  challengeTrackingModeEnum,
  challengeParticipantStatusEnum,
} from './enums'
import { workspaces, workspaceMembers } from './workspaces'
import { nods } from './nods'

export const challenges = pgTable(
  'challenges',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    imageUrl: varchar('image_url', { length: 500 }),

    challengeType: challengeTypeEnum('challenge_type')
      .notNull()
      .default('individual'),
    status: challengeStatusEnum().notNull().default('draft'),

    startDate: timestamp('start_date').notNull(),
    endDate: timestamp('end_date'),
    isOngoing: boolean('is_ongoing').default(false),

    goalDescription: text('goal_description'),
    goalMetric: varchar('goal_metric', { length: 100 }),
    goalTarget: integer('goal_target').notNull(),

    trackingMode: challengeTrackingModeEnum('tracking_mode')
      .notNull()
      .default('self_report'),
    approvalRequired: boolean('approval_required').default(false),

    pointsReward: integer('points_reward').notNull().default(0),
    participationPoints: integer('participation_points').default(0),
    teamWinnerBonusPoints: integer('team_winner_bonus_points').default(0),
    badgeDefinitionId: uuid('badge_definition_id'),

    maxParticipants: integer('max_participants'),
    departmentFilter: text('department_filter').array(),

    createdByMemberId: uuid('created_by_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'restrict' }),

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_challenges_workspace_id').on(t.workspaceId),
    index('idx_challenges_status').on(t.status),
    index('idx_challenges_workspace_status').on(t.workspaceId, t.status),
  ],
)

export const challengeParticipants = pgTable(
  'challenge_participants',
  {
    id: uuid().primaryKey().defaultRandom(),
    challengeId: uuid('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    joinedAt: timestamp('joined_at').defaultNow(),
    currentProgress: integer('current_progress').notNull().default(0),
    completedAt: timestamp('completed_at'),
    status: challengeParticipantStatusEnum().notNull().default('active'),
    feedPostId: uuid('feed_post_id').references(() => nods.id, {
      onDelete: 'set null',
    }),
  },
  (t) => [
    unique('uq_challenge_participant').on(t.challengeId, t.memberId),
    index('idx_challenge_participants_challenge').on(t.challengeId),
    index('idx_challenge_participants_member').on(t.memberId),
  ],
)

export const challengeProgressLogs = pgTable(
  'challenge_progress_logs',
  {
    id: uuid().primaryKey().defaultRandom(),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => challengeParticipants.id, { onDelete: 'cascade' }),
    progressValue: integer('progress_value').notNull().default(1),
    note: text(),
    evidenceUrl: varchar('evidence_url', { length: 500 }),
    loggedAt: timestamp('logged_at').defaultNow(),
    approvedAt: timestamp('approved_at'),
    approvedByMemberId: uuid('approved_by_member_id').references(
      () => workspaceMembers.id,
      { onDelete: 'set null' },
    ),
    rejectedAt: timestamp('rejected_at'),
    rejectedByMemberId: uuid('rejected_by_member_id').references(
      () => workspaceMembers.id,
      { onDelete: 'set null' },
    ),
  },
  (t) => [
    index('idx_progress_logs_participant').on(t.participantId),
    index('idx_progress_logs_logged_at').on(t.loggedAt),
  ],
)

export const challengeTeams = pgTable(
  'challenge_teams',
  {
    id: uuid().primaryKey().defaultRandom(),
    challengeId: uuid('challenge_id')
      .notNull()
      .references(() => challenges.id, { onDelete: 'cascade' }),
    teamName: varchar('team_name', { length: 255 }).notNull(),
    department: varchar({ length: 255 }),
    totalProgress: integer('total_progress').notNull().default(0),
  },
  (t) => [
    index('idx_challenge_teams_challenge').on(t.challengeId),
    unique('uq_challenge_team_name').on(t.challengeId, t.teamName),
  ],
)

export const challengeTeamMembers = pgTable(
  'challenge_team_members',
  {
    id: uuid().primaryKey().defaultRandom(),
    challengeTeamId: uuid('challenge_team_id')
      .notNull()
      .references(() => challengeTeams.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  },
  (t) => [
    unique('uq_challenge_team_member').on(t.challengeTeamId, t.memberId),
    index('idx_challenge_team_members_team').on(t.challengeTeamId),
  ],
)
