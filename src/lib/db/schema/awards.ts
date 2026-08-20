import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import {
  awardProgramStatusEnum,
  awardCycleStatusEnum,
  awardSelectionModeEnum,
  awardRecurrenceEnum,
  nominationStatusEnum,
} from './enums'
import { workspaces, workspaceMembers } from './workspaces'
import { workspaceValues } from './teams'
import { nods } from './nods'

export const awardPrograms = pgTable(
  'award_programs',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    imageUrl: varchar('image_url', { length: 500 }),
    themeColor: varchar('theme_color', { length: 7 }),
    valueId: uuid('value_id').references(() => workspaceValues.id, {
      onDelete: 'set null',
    }),
    status: awardProgramStatusEnum().default('draft'),
    selectionMode: awardSelectionModeEnum('selection_mode').notNull(),
    recurrence: awardRecurrenceEnum().notNull(),
    maxNominationsPerMember: integer('max_nominations_per_member').default(1),
    selfNominationAllowed: boolean('self_nomination_allowed').default(false),
    eligibilityRule: jsonb('eligibility_rule'),
    pointsForWinner: integer('points_for_winner').default(0),
    pointsForNominees: integer('points_for_nominees').default(0),
    badgeDefinitionId: uuid('badge_definition_id'),
    badgePerCycle: boolean('badge_per_cycle').default(false),
    feedbackShareMode: varchar('feedback_share_mode', { length: 20 }).default(
      'manual',
    ),
    feedbackDefaultAttribution: varchar('feedback_default_attribution', {
      length: 20,
    }).default('attributed'),
    currentCycleId: uuid('current_cycle_id'),
    createdByMemberId: uuid('created_by_member_id')
      .notNull()
      .references(() => workspaceMembers.id),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_award_programs_workspace').on(t.workspaceId),
    index('idx_award_programs_status').on(t.status),
  ],
)

export const awardProgramCycles = pgTable(
  'award_program_cycles',
  {
    id: uuid().primaryKey().defaultRandom(),
    programId: uuid('program_id')
      .notNull()
      .references(() => awardPrograms.id, { onDelete: 'cascade' }),
    cycleNumber: integer('cycle_number').notNull(),
    status: awardCycleStatusEnum().default('nominations_open'),
    nominationStartDate: timestamp('nomination_start_date').notNull(),
    nominationEndDate: timestamp('nomination_end_date').notNull(),
    votingStartDate: timestamp('voting_start_date'),
    votingEndDate: timestamp('voting_end_date'),
    winnerId: uuid('winner_id').references(() => workspaceMembers.id),
    winnerAnnouncedAt: timestamp('winner_announced_at'),
    feedPostId: uuid('feed_post_id').references(() => nods.id),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_program_cycle').on(t.programId, t.cycleNumber),
    index('idx_award_cycles_program').on(t.programId),
    index('idx_award_cycles_status').on(t.status),
  ],
)

export const awardProgramJudges = pgTable(
  'award_program_judges',
  {
    id: uuid().primaryKey().defaultRandom(),
    cycleId: uuid('cycle_id')
      .notNull()
      .references(() => awardProgramCycles.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    addedByMemberId: uuid('added_by_member_id')
      .notNull()
      .references(() => workspaceMembers.id),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_judge_cycle_member').on(t.cycleId, t.memberId),
    index('idx_award_judges_cycle').on(t.cycleId),
  ],
)

export const awardNominations = pgTable(
  'award_nominations',
  {
    id: uuid().primaryKey().defaultRandom(),
    cycleId: uuid('cycle_id')
      .notNull()
      .references(() => awardProgramCycles.id, { onDelete: 'cascade' }),
    nominatorMemberId: uuid('nominator_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    nomineeMemberId: uuid('nominee_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    reason: text().notNull(),
    status: nominationStatusEnum().default('pending'),
    feedbackShared: boolean('feedback_shared').default(false),
    feedbackSharedAt: timestamp('feedback_shared_at'),
    feedbackSharedBy: uuid('feedback_shared_by').references(
      () => workspaceMembers.id,
    ),
    feedbackAttributionMode: varchar('feedback_attribution_mode', {
      length: 20,
    }),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_nomination_per_nominator_nominee').on(
      t.cycleId,
      t.nominatorMemberId,
      t.nomineeMemberId,
    ),
    index('idx_nominations_cycle').on(t.cycleId),
    index('idx_nominations_nominee').on(t.nomineeMemberId),
    index('idx_nominations_nominator').on(t.nominatorMemberId),
    index('idx_nominations_status').on(t.status),
  ],
)

export const awardNominationVotes = pgTable(
  'award_nomination_votes',
  {
    id: uuid().primaryKey().defaultRandom(),
    nominationId: uuid('nomination_id')
      .notNull()
      .references(() => awardNominations.id, { onDelete: 'cascade' }),
    voterMemberId: uuid('voter_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_vote_nomination_voter').on(t.nominationId, t.voterMemberId),
    index('idx_nomination_votes_nomination').on(t.nominationId),
    index('idx_nomination_votes_voter').on(t.voterMemberId),
  ],
)
