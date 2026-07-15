# 05 -- Nominations & Awards

Product 5 of 6 in the **Recognize** suite. Formal recognition programs that workspace admins create and manage, enabling structured peer nominations, judge/vote-based selection, and celebratory winner announcements on the feed.

---

## 1. Overview

Day-to-day peer recognition (spotlights, value tags, points) handles informal appreciation. Nominations & Awards adds a **formal, programmatic layer**: recurring or one-time award programs with defined nomination periods, selection workflows, and public winner announcements.

### Core concepts

| Concept | Description |
|---|---|
| **Award Program** | A named, reusable award (e.g. "Employee of the Month"). Defines rules, schedule, and selection mode. |
| **Cycle** | One instance of a program's lifecycle. Recurring programs spawn a new cycle each period. One-time programs have exactly one cycle. |
| **Selection Mode** | How the winner is chosen: **judge panel** (admin/managers review and pick) or **open vote** (all eligible members vote). |
| **Nomination** | A member putting forward a colleague with a written justification. |
| **Winner Announcement** | A special feed post (postType `nomination_winner`) with celebration card, optional points award, and optional badge. |

### Lifecycle at a glance

```
Create Program (draft)
    |
    v
Activate Program
    |
    v
[Cycle starts] --> Nominations Open --> Voting/Judging --> Winner Selected --> Announced on Feed
    |                                                                              |
    v (recurring)                                                                  |
    next cycle <---------------------------------------------------------------+
```

---

## 2. User Stories

### Admin stories

1. **US-A1**: As a workspace admin, I can create an "Employee of the Month" program with monthly recurrence, judge panel selection, and 500 points for the winner, so that I have a structured recognition cadence.
2. **US-A2**: As a workspace admin, I can create a one-time "Hackathon MVP" award with open vote selection, so that the whole team can vote on who contributed most.
3. **US-A3**: As a workspace admin, I can set eligibility rules (e.g. only Engineering department, or members with 6+ months tenure) so that programs are appropriately scoped.
4. **US-A4**: As a workspace admin, I can review all nominations for a cycle, shortlist candidates, and select a winner (judge panel mode), so that the selection is deliberate and fair.
5. **US-A5**: As a workspace admin, I can close nominations early or extend the deadline if participation is low, so that the program runs flexibly.
6. **US-A6**: As a workspace admin, I can edit a program's settings (name, points, recurrence, eligibility) while it is in draft or between cycles, so that I can refine the program over time.
7. **US-A7**: As a workspace admin, I can archive a program so that it no longer appears in active listings but its history is preserved.
8. **US-A8**: As a workspace admin, I can view nomination analytics (participation rate, who nominates whom, department breakdown) so that I can gauge engagement.
9. **US-A9**: As a workspace admin, I can set up a judge panel of specific managers for a program cycle, so that selection is delegated to a trusted group.
10. **US-A10**: As a workspace admin, I can break a tie in open vote mode by manually selecting the winner from the tied nominees.

### Member stories

11. **US-M1**: As a workspace member, I can nominate a colleague for an active program with a written justification, so that I can advocate for their recognition.
12. **US-M2**: As a workspace member, I can nominate different colleagues for different programs, each with its own justification.
13. **US-M3**: As a workspace member, I can withdraw my nomination before the nomination period closes, in case I change my mind.
14. **US-M4**: As a workspace member, I can vote on nominees when a program is in open vote mode, so that I participate in the selection.
15. **US-M5**: As a workspace member, I can view my nomination history (nominations I have given and received) from my profile.
16. **US-M6**: As a workspace member, I see a celebration post in the feed when a winner is announced, with the program name, winner, and reason.
17. **US-M7**: As a workspace member, I can browse the Hall of Fame to see past winners grouped by program and filtered by time period.

---

## 3. Database Schema Changes

### 3.1 New enums

Add to `src/lib/db/schema/enums.ts`:

```typescript
export const awardProgramStatusEnum = pgEnum('award_program_status', [
  'draft',
  'active',
  'paused',
  'archived',
])

export const awardCycleStatusEnum = pgEnum('award_cycle_status', [
  'nominations_open',
  'voting_open',
  'judging',
  'completed',
])

export const awardSelectionModeEnum = pgEnum('award_selection_mode', [
  'judge_panel',
  'open_vote',
])

export const awardRecurrenceEnum = pgEnum('award_recurrence', [
  'one_time',
  'monthly',
  'quarterly',
  'annual',
])

export const nominationStatusEnum = pgEnum('nomination_status', [
  'pending',
  'shortlisted',
  'winner',
  'rejected',
])
```

### 3.2 New tables

Add a new file `src/lib/db/schema/awards.ts`:

```typescript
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
import { nods } from './nods'

// ---------- award_programs ----------

export const awardPrograms = pgTable(
  'award_programs',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    emoji: varchar({ length: 10 }),
    iconUrl: varchar('icon_url', { length: 500 }),
    status: awardProgramStatusEnum().default('draft'),
    selectionMode: awardSelectionModeEnum('selection_mode').notNull(),
    recurrence: awardRecurrenceEnum().notNull(),
    maxNominationsPerMember: integer('max_nominations_per_member').default(1),
    selfNominationAllowed: boolean('self_nomination_allowed').default(false),
    eligibilityRule: jsonb('eligibility_rule'),
    // See section 3.3 for eligibilityRule shape
    pointsForWinner: integer('points_for_winner').default(0),
    pointsForNominees: integer('points_for_nominees').default(0),
    badgeDefinitionId: uuid('badge_definition_id'),
    // FK to badge_definitions added when badges feature lands
    badgePerCycle: boolean('badge_per_cycle').default(false),
    // false = same badge each cycle; true = distinct badge variant per cycle
    currentCycleId: uuid('current_cycle_id'),
    // Set after first cycle created; nullable FK resolved below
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

// ---------- award_program_cycles ----------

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

// ---------- award_program_judges ----------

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

// ---------- award_nominations ----------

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

// ---------- award_nomination_votes ----------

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
```

### 3.3 Eligibility rule JSONB shape

```typescript
type EligibilityRule = {
  departments?: string[]       // Only members in these departments
  minTenureMonths?: number     // Minimum months since employmentStartDate
  excludeManagers?: boolean    // Exclude members with role = 'manager'
  excludeAdmins?: boolean      // Exclude workspace_admin role
  specificMemberIds?: string[] // Whitelist (overrides other filters)
}
```

Example: `{ departments: ["Engineering", "Design"], minTenureMonths: 6 }`

### 3.4 Notification type additions

Add to the `notificationTypeEnum` values:

```typescript
'nominations_open',         // A program opened for nominations
'nomination_received',      // You were nominated
'voting_open',              // Voting period started
'vote_reminder',            // Reminder to vote before deadline
'award_winner',             // You won an award
'award_winner_announced',   // Winner announced (broadcast to all)
'judge_assigned',           // You were assigned as a judge
```

### 3.5 Points transaction type addition

Add to `pointsTxTypeEnum`:

```typescript
'award_winner',    // Points awarded for winning a program
'award_nominee',   // Participation points for being nominated
```

### 3.6 Schema barrel export

Add to `src/lib/db/schema/index.ts`:

```typescript
export * from './awards'
```

---

## 4. Server Functions

File: `src/lib/workspace-awards.functions.ts`

All functions use `createServerFn` from `@tanstack/react-start`. Authorization checks enforce workspace membership and admin/manager role where noted.

### 4.1 Program management (admin only)

```typescript
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

// --- Shared schemas ---

const eligibilityRuleSchema = z.object({
  departments: z.array(z.string()).optional(),
  minTenureMonths: z.number().int().min(0).optional(),
  excludeManagers: z.boolean().optional(),
  excludeAdmins: z.boolean().optional(),
  specificMemberIds: z.array(z.string().uuid()).optional(),
}).optional()

const createAwardProgramSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
  emoji: z.string().max(10).optional(),
  iconUrl: z.string().url().max(500).optional(),
  selectionMode: z.enum(['judge_panel', 'open_vote']),
  recurrence: z.enum(['one_time', 'monthly', 'quarterly', 'annual']),
  maxNominationsPerMember: z.number().int().min(1).max(20).default(1),
  selfNominationAllowed: z.boolean().default(false),
  eligibilityRule: eligibilityRuleSchema,
  pointsForWinner: z.number().int().min(0).default(0),
  pointsForNominees: z.number().int().min(0).default(0),
  badgeDefinitionId: z.string().uuid().optional(),
  badgePerCycle: z.boolean().default(false),
})

export const createAwardProgram = createServerFn({ method: 'POST' })
  .validator(createAwardProgramSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace admin
    // 2. Insert into award_programs with status = 'draft'
    // 3. Return created program
  })

const updateAwardProgramSchema = z.object({
  programId: z.string().uuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).optional(),
  emoji: z.string().max(10).optional(),
  iconUrl: z.string().url().max(500).optional(),
  selectionMode: z.enum(['judge_panel', 'open_vote']).optional(),
  recurrence: z.enum(['one_time', 'monthly', 'quarterly', 'annual']).optional(),
  maxNominationsPerMember: z.number().int().min(1).max(20).optional(),
  selfNominationAllowed: z.boolean().optional(),
  eligibilityRule: eligibilityRuleSchema,
  pointsForWinner: z.number().int().min(0).optional(),
  pointsForNominees: z.number().int().min(0).optional(),
  badgeDefinitionId: z.string().uuid().nullable().optional(),
  badgePerCycle: z.boolean().optional(),
})

export const updateAwardProgram = createServerFn({ method: 'POST' })
  .validator(updateAwardProgramSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace admin
    // 2. Block updates to selectionMode/recurrence if an active cycle exists
    // 3. Update award_programs row
    // 4. Return updated program
  })

export const deleteAwardProgram = createServerFn({ method: 'POST' })
  .validator(z.object({ programId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace admin
    // 2. If active cycle exists, complete/cancel it first
    // 3. Set status = 'archived', set updatedAt
    // 4. Soft delete -- do NOT hard delete (history preservation)
  })

export const getAwardPrograms = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    status: z.enum(['draft', 'active', 'paused', 'archived']).optional(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace member
    // 2. Members see active programs only; admins see all statuses
    // 3. Include current cycle summary (status, nomination count, days remaining)
    // 4. Return list ordered by createdAt desc
  })

export const getAwardProgram = createServerFn({ method: 'GET' })
  .validator(z.object({ programId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace member
    // 2. Return program with current cycle detail:
    //    - cycle status, dates, nomination count
    //    - nominees (if voting open or cycle completed)
    //    - vote counts (admin-only during voting; public after completion)
    //    - judges list (if judge_panel mode)
    //    - winner info (if completed)
  })

export const activateProgram = createServerFn({ method: 'POST' })
  .validator(z.object({ programId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Transition status from 'draft' to 'active'
    // 3. Does NOT start a cycle -- that is a separate action
  })

export const pauseProgram = createServerFn({ method: 'POST' })
  .validator(z.object({ programId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Set status to 'paused'
    // 3. If an active cycle exists, freeze it (no new nominations/votes accepted)
  })

### 4.2 Cycle management (admin only)

```typescript
const startNewCycleSchema = z.object({
  programId: z.string().uuid(),
  nominationStartDate: z.string().datetime(),
  nominationEndDate: z.string().datetime(),
  votingStartDate: z.string().datetime().optional(),
  votingEndDate: z.string().datetime().optional(),
  judgeIds: z.array(z.string().uuid()).optional(),
})

export const startNewCycle = createServerFn({ method: 'POST' })
  .validator(startNewCycleSchema)
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Verify program status is 'active'
    // 3. Verify no cycle currently in progress (status != 'completed')
    // 4. Determine cycleNumber (max existing + 1, or 1)
    // 5. Insert award_program_cycles row with status 'nominations_open'
    // 6. If judge_panel mode and judgeIds provided, insert award_program_judges rows
    // 7. Update award_programs.currentCycleId
    // 8. Send 'nominations_open' notification to eligible members
    // 9. Return created cycle
  })

export const extendNominationDeadline = createServerFn({ method: 'POST' })
  .validator(z.object({
    cycleId: z.string().uuid(),
    newEndDate: z.string().datetime(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Verify cycle is in nominations_open status
    // 3. Verify newEndDate > current nominationEndDate
    // 4. Update nominationEndDate
  })

export const transitionCycleToVoting = createServerFn({ method: 'POST' })
  .validator(z.object({
    cycleId: z.string().uuid(),
    votingEndDate: z.string().datetime().optional(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Verify cycle status is 'nominations_open'
    // 3. Verify program selectionMode is 'open_vote'
    // 4. Verify at least 2 nominations exist
    // 5. Update cycle status to 'voting_open', set votingStartDate = now
    // 6. Send 'voting_open' notification to eligible members
  })

export const transitionCycleToJudging = createServerFn({ method: 'POST' })
  .validator(z.object({ cycleId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Verify cycle status is 'nominations_open'
    // 3. Verify program selectionMode is 'judge_panel'
    // 4. Verify at least 1 judge assigned
    // 5. Update cycle status to 'judging'
    // 6. Send 'judge_assigned' notification to judges (if not already sent)
  })

export const closeCycle = createServerFn({ method: 'POST' })
  .validator(z.object({
    cycleId: z.string().uuid(),
    winnerId: z.string().uuid().optional(),
    // winnerId required for judge_panel mode; for open_vote, auto-determined unless tie
  }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Verify cycle status is 'voting_open' or 'judging'
    // 3. Determine winner:
    //    - open_vote: nominee with most votes; if tie, require winnerId
    //    - judge_panel: require winnerId
    // 4. Update winning nomination status to 'winner'
    // 5. Update cycle winnerId, status to 'completed'
    // 6. Do NOT announce yet -- that is a separate action
  })
```

### 4.3 Nominations

```typescript
const submitNominationSchema = z.object({
  cycleId: z.string().uuid(),
  nomineeMemberId: z.string().uuid(),
  reason: z.string().min(10).max(2000),
})

export const submitNomination = createServerFn({ method: 'POST' })
  .validator(submitNominationSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace member
    // 2. Verify cycle status is 'nominations_open'
    // 3. Verify nomination deadline not passed
    // 4. Verify caller has not exceeded maxNominationsPerMember for this cycle
    // 5. Verify caller != nominee (unless selfNominationAllowed)
    // 6. Verify nominee meets eligibility rules
    // 7. Verify no duplicate (same nominator + nominee for this cycle)
    // 8. Insert award_nominations row with status 'pending'
    // 9. Send 'nomination_received' notification to nominee
    // 10. Return created nomination
  })

export const withdrawNomination = createServerFn({ method: 'POST' })
  .validator(z.object({ nominationId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Verify caller is the nominator
    // 2. Verify cycle is still in 'nominations_open' status
    // 3. Hard delete the nomination row (no history needed for withdrawals)
  })

export const getNominations = createServerFn({ method: 'GET' })
  .validator(z.object({
    cycleId: z.string().uuid(),
    status: z.enum(['pending', 'shortlisted', 'winner', 'rejected']).optional(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace member
    // 2. Access control:
    //    - Admin/judges: see all nominations with reasons
    //    - Members during nominations_open: see only their own submitted nominations
    //    - Members during voting_open: see all nominees (names + reasons) for voting
    //    - Members after completion: see all nominees + winner
    // 3. Include nominator name, nominee name, reason, status
    // 4. If voting_open or completed, include vote counts
  })

export const getMyNominations = createServerFn({ method: 'GET' })
  .validator(z.object({ workspaceId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Return nominations grouped into two sections:
    //    a. "Given" -- nominations where caller is nominatorMemberId
    //    b. "Received" -- nominations where caller is nomineeMemberId
    // 2. Include program name, cycle info, status, reason
    // 3. Ordered by createdAt desc
  })
```

### 4.4 Voting (open vote mode)

```typescript
export const castVote = createServerFn({ method: 'POST' })
  .validator(z.object({ nominationId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace member
    // 2. Verify cycle status is 'voting_open'
    // 3. Verify voting deadline not passed
    // 4. Verify caller is not the nominee (cannot vote for yourself)
    // 5. Verify no existing vote from this member for this nomination
    // 6. Insert award_nomination_votes row
    // 7. Return success
  })

export const removeVote = createServerFn({ method: 'POST' })
  .validator(z.object({ nominationId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Verify caller is the voter
    // 2. Verify cycle status is 'voting_open'
    // 3. Delete vote row
  })

export const getVoteCounts = createServerFn({ method: 'GET' })
  .validator(z.object({ cycleId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // 1. Access control:
    //    - Admin: always visible
    //    - Members: only after cycle status = 'completed'
    // 2. Return nominations with vote count, ordered by votes desc
  })
```

### 4.5 Judging (judge panel mode)

```typescript
export const addJudge = createServerFn({ method: 'POST' })
  .validator(z.object({
    cycleId: z.string().uuid(),
    memberId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Verify cycle is not completed
    // 3. Verify member is not already a nominee in this cycle
    // 4. Insert award_program_judges row
    // 5. Send 'judge_assigned' notification
  })

export const removeJudge = createServerFn({ method: 'POST' })
  .validator(z.object({
    cycleId: z.string().uuid(),
    memberId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Verify cycle is not completed
    // 3. Delete judge row
  })

export const shortlistNomination = createServerFn({ method: 'POST' })
  .validator(z.object({
    nominationId: z.string().uuid(),
    shortlisted: z.boolean(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify caller is admin or assigned judge for this cycle
    // 2. Verify cycle status is 'judging'
    // 3. Update nomination status to 'shortlisted' or back to 'pending'
  })

export const selectWinner = createServerFn({ method: 'POST' })
  .validator(z.object({
    cycleId: z.string().uuid(),
    nominationId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify caller is admin (only admin can make final selection, not judges)
    // 2. Verify cycle status is 'judging'
    // 3. Set nomination status to 'winner'
    // 4. Set all other nominations to 'rejected' (unless already shortlisted -- keep as shortlisted)
    // 5. Update cycle winnerId to nomination's nomineeMemberId
    // 6. Update cycle status to 'completed'
    // 7. Do NOT auto-announce -- admin calls announceWinner separately
  })
```

### 4.6 Winner announcement

```typescript
export const announceWinner = createServerFn({ method: 'POST' })
  .validator(z.object({
    cycleId: z.string().uuid(),
    customMessage: z.string().max(2000).optional(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Verify cycle status is 'completed' and winner exists
    // 3. Verify not already announced (winnerAnnouncedAt is null)
    // 4. Create feed post (nods table) with:
    //    - postType: 'nomination_winner'
    //    - workspaceId from program
    //    - messageBody: generated celebration text + optional customMessage
    //    - metadata in customization JSONB: { programId, cycleId, winnerId, programName, reason }
    // 5. Award points to winner if pointsForWinner > 0:
    //    - Insert points_transactions with type 'award_winner'
    //    - Update member's pointsRedeemableBalance and pointsEarnedLifetime
    // 6. Award participation points to all nominees if pointsForNominees > 0:
    //    - Insert points_transactions with type 'award_nominee' for each nominee
    //    - Update their pointsRedeemableBalance and pointsEarnedLifetime
    // 7. Award badge to winner if badgeDefinitionId set (deferred to badge feature)
    // 8. Update cycle: winnerAnnouncedAt = now, feedPostId = new nod id
    // 9. Send notifications:
    //    - 'award_winner' to the winner
    //    - 'award_winner_announced' to all workspace members
    // 10. If program is recurring, do NOT auto-start next cycle (admin does it manually)
  })
```

### 4.7 Analytics

```typescript
export const getAwardProgramAnalytics = createServerFn({ method: 'GET' })
  .validator(z.object({
    programId: z.string().uuid(),
    cycleId: z.string().uuid().optional(),
  }))
  .handler(async ({ data }) => {
    // 1. Verify admin
    // 2. Return:
    //    - Total nominations across cycles (or for specific cycle)
    //    - Unique nominators count / total eligible members = participation rate
    //    - Department breakdown (nominations by department)
    //    - Top nominators (who nominates most)
    //    - Top nominees (who gets nominated most)
    //    - Vote participation rate (for open_vote programs)
    //    - Cycle-over-cycle trend (for recurring programs)
  })
```

### 4.8 Hall of Fame

```typescript
export const getHallOfFame = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    programId: z.string().uuid().optional(),
    limit: z.number().int().min(1).max(100).default(20),
    offset: z.number().int().min(0).default(0),
  }))
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace member
    // 2. Query completed cycles with winners
    // 3. Join with program name, winner member details, winning nomination reason
    // 4. Order by winnerAnnouncedAt desc
    // 5. If programId provided, filter to that program
    // 6. Return paginated list:
    //    { programName, programEmoji, cyclePeriod, winnerName, winnerAvatarUrl,
    //      reason, announcedAt, pointsAwarded }
  })
```

---

## 5. UI/UX Flow

### 5.1 Navigation

- **Workspace nav**: "Awards" menu item (trophy icon) between existing nav items
- Links to `/workspace/:slug/awards`

### 5.2 Award Programs List Page

**Route**: `src/routes/_protected/workspace.$slug/awards.tsx`

- Header: "Awards & Nominations" with "Create Program" button (admin only)
- Tab filters: Active | Completed | Draft | Archived (admin sees all tabs; members see Active and Completed)
- Each program card shows:
  - Emoji/icon + program name
  - Selection mode badge ("Judge Panel" or "Open Vote")
  - Recurrence badge ("Monthly", "One-Time", etc.)
  - Current cycle status pill (e.g. "Nominations Open -- 5 days left")
  - Nomination count for current cycle
  - Action button: "Nominate" (if nominations open), "Vote" (if voting open), "View Results" (if completed)

### 5.3 Program Detail Page

**Route**: `src/routes/_protected/workspace.$slug/awards.$programId.tsx`

- Program header: emoji, name, description, settings summary
- **Current Cycle section**:
  - Status timeline: Nominations -> Voting/Judging -> Completed (visual progress bar)
  - Dates with countdown
  - Nominee cards (visible during voting/after completion):
    - Member avatar + name + department
    - Nomination reason (truncated, expandable)
    - Vote button (if open_vote and voting_open)
    - Vote count (admin always; members after completion)
  - "Nominate Someone" button (if nominations_open)
- **Past Cycles** accordion (for recurring programs)
- **Admin Panel** (admin only, collapsible):
  - Transition buttons: "Close Nominations", "Start Voting/Judging", "Select Winner", "Announce Winner"
  - Judge management (add/remove)
  - Edit program settings
  - Analytics summary

### 5.4 Nomination Form Modal

Triggered from program detail or program list card.

- **Nominee selector**: searchable dropdown of eligible workspace members (filtered by eligibility rules; exclude self if selfNominationAllowed is false)
- **Reason/justification**: textarea, min 10 chars, max 2000 chars
- **Preview** before submit
- **Remaining nominations**: "You have 2 of 3 nominations remaining for this cycle"
- Submit button: "Submit Nomination"

### 5.5 Voting Interface

Shown on program detail page when cycle status is `voting_open`.

- List of nominees with:
  - Avatar, name, department
  - Nomination reasons (all reasons for this nominee, grouped)
  - "Vote" button (filled if already voted, click to toggle)
- Members can vote for multiple nominees (one vote per nominee, not ranked)
- Live vote count hidden from members during voting (admin sees it)
- Countdown timer to voting deadline

### 5.6 Judge Panel View

Visible to assigned judges and admin when cycle is in `judging` status.

- All nominations listed with full details
- Shortlist toggle per nomination
- Shortlisted nominations highlighted
- "Select Winner" button (admin only) opens confirmation with dropdown of shortlisted nominees
- Judge notes field (stored in JSONB on cycle, stretch goal)

### 5.7 Winner Announcement Feed Card

Special post in the workspace feed with postType `nomination_winner`.

- Distinct visual treatment: celebration border/background, trophy icon
- Program name + emoji
- Winner: large avatar, full name, job title
- Winning reason (from nomination)
- Points awarded (if any): "+500 points"
- Badge awarded (if any): badge icon + name
- Reactions and comments enabled (standard nod interactions)
- Custom message from admin (if provided)

### 5.8 Hall of Fame Page

**Route**: `src/routes/_protected/workspace.$slug/awards.hall-of-fame.tsx`

- Linked from awards list page header
- Filter by program (dropdown)
- Timeline or grid view of past winners
- Each entry: program icon, winner avatar + name, cycle period (e.g. "June 2026"), reason excerpt
- Click to expand for full reason and cycle details

### 5.9 My Nominations (Member Profile Tab)

Accessible from member profile or a "My Activity" section in the awards area.

- Two sections:
  - **Nominations Given**: list of people I nominated, with program, reason, and outcome (pending/winner/rejected)
  - **Nominations Received**: list of nominations I received, with nominator name (or "Anonymous" if we add that feature later), reason, and outcome

---

## 6. Program Lifecycle

### 6.1 State machine: Award Program

```
  draft ──publish──> active ──pause──> paused
    ^                  |                  |
    |                  |     resume       |
    |                  |<─────────────────+
    |                  |
    |                  +──archive──> archived (terminal)
    |
    +──────────────────── (admin can revert to draft if no cycles exist)
```

**Transition rules:**

| From | To | Trigger | Conditions |
|---|---|---|---|
| draft | active | Admin clicks "Activate" | Name and selectionMode set |
| active | paused | Admin clicks "Pause" | Any time; freezes current cycle |
| paused | active | Admin clicks "Resume" | Unfreezes current cycle (deadlines may need extending) |
| active | archived | Admin clicks "Archive" | No cycle in progress, or admin force-closes current cycle first |
| draft | archived | Admin clicks "Delete" | No cycles ever created |

### 6.2 State machine: Award Cycle

```
nominations_open ──> voting_open ──> completed    (open_vote mode)
nominations_open ──> judging ──> completed         (judge_panel mode)
```

**Transition rules:**

| From | To | Trigger | Conditions |
|---|---|---|---|
| nominations_open | voting_open | Admin manual or auto at nominationEndDate | open_vote mode; at least 2 nominations |
| nominations_open | judging | Admin manual or auto at nominationEndDate | judge_panel mode; at least 1 nomination; at least 1 judge assigned |
| voting_open | completed | Admin selects winner or auto at votingEndDate | At least 1 vote cast; winner determined (or tie broken by admin) |
| judging | completed | Admin selects winner | Winner nominationId provided |

### 6.3 Automatic transitions (cron job)

A scheduled job (e.g. daily at midnight UTC or workspace timezone) checks for:

1. **Nomination deadline passed** (nominationEndDate < now, status still `nominations_open`):
   - If 0 nominations: notify admin, keep cycle open (admin decides to extend or skip)
   - If 1+ nominations and open_vote: transition to `voting_open`
   - If 1+ nominations and judge_panel: transition to `judging`

2. **Voting deadline passed** (votingEndDate < now, status still `voting_open`):
   - Determine winner by highest vote count
   - If tie: notify admin to break tie, do NOT auto-complete
   - If clear winner: transition to `completed`, set winnerId

3. **Vote reminders**: 24 hours before votingEndDate, send `vote_reminder` to members who have not voted yet.

4. **Recurring cycle auto-creation**: NOT automatic. Admin manually starts each cycle. Rationale: avoids zombie programs running unattended.

---

## 7. Points Integration

### 7.1 Points for winner

- Configured per program via `pointsForWinner` (integer, default 0)
- Awarded at announcement time (not at winner selection time)
- Points type: `redeemable` balance
- Transaction type: `award_winner`
- Reference: `refType = 'award_cycle'`, `refId = cycleId`

### 7.2 Points for nominees

- Configured per program via `pointsForNominees` (integer, default 0)
- Awarded at announcement time to all nominees in the cycle (except the winner, who gets `pointsForWinner`)
- Points type: `redeemable` balance
- Transaction type: `award_nominee`
- Reference: `refType = 'award_cycle'`, `refId = cycleId`

### 7.3 Budget source

- Points are minted (workspace-level), not deducted from any member's allowance
- Admin is responsible for ensuring total points awarded aligns with workspace budget
- No automatic budget check at program creation (could be a future enhancement)

---

## 8. Badge Integration

> Note: Badge definitions table is part of a separate feature spec. This section describes the integration contract.

### 8.1 Association

- `awardPrograms.badgeDefinitionId` links the program to a badge template
- If set, the winner automatically receives this badge on announcement

### 8.2 Badge metadata

- Badge should display "Awarded for: [Program Name] -- [Cycle Period]"
- Example: "Employee of the Month -- June 2026"

### 8.3 Recurring program badge strategy

- `badgePerCycle = false` (default): same badge for every cycle winner. Badge count shows how many times won.
- `badgePerCycle = true`: each cycle generates a unique badge variant (e.g. "Employee of the Month -- June 2026" vs "Employee of the Month -- July 2026"). Implementation deferred to badge feature.

---

## 9. Notifications

| Event | Type | Recipients | Content |
|---|---|---|---|
| Program opens for nominations | `nominations_open` | All eligible members | "[Program Name] is now accepting nominations. Nominate a colleague!" |
| Nomination received | `nomination_received` | The nominee | "[Nominator Name] nominated you for [Program Name]!" |
| Voting opens | `voting_open` | All eligible members | "Voting is now open for [Program Name]. Cast your vote!" |
| Vote reminder | `vote_reminder` | Members who have not voted | "Voting for [Program Name] closes in 24 hours. Don't forget to vote!" |
| Winner announced (to winner) | `award_winner` | The winner | "Congratulations! You won [Program Name]! +[Points] points" |
| Winner announced (broadcast) | `award_winner_announced` | All workspace members | "[Winner Name] won [Program Name]! Check out the announcement." |
| Judge assigned | `judge_assigned` | The judge | "You've been added as a judge for [Program Name]. Review nominations when judging begins." |

### 9.1 Notification data payload

All notifications include in `data` JSONB:

```typescript
{
  workspaceId: string
  programId: string
  cycleId: string
  programName: string
  // Additional fields vary by type:
  nominatorName?: string     // for nomination_received
  winnerName?: string        // for award_winner_announced
  pointsAwarded?: number     // for award_winner
}
```

---

## 10. Edge Cases & Validation

### 10.1 No nominations received

- Cron detects nominationEndDate passed with 0 nominations
- Cycle stays in `nominations_open` (does not auto-transition)
- Admin receives a notification: "No nominations received for [Program Name]. Extend the deadline or skip this cycle."
- Admin can extend deadline or manually close/skip the cycle

### 10.2 Tie in open vote

- When votingEndDate passes and 2+ nominees have the same highest vote count:
  - Cycle does NOT auto-complete
  - Admin notified: "[Program Name] has a tie between [Names]. Please break the tie."
  - Admin calls `closeCycle` with explicit `winnerId` to break tie

### 10.3 Self-nomination

- Controlled by `selfNominationAllowed` boolean on the program
- Default: false
- When false, `submitNomination` rejects if nominatorMemberId === nomineeMemberId

### 10.4 Nominee leaves workspace

- If a nominee's workspace_members.status changes to inactive/removed during an active cycle:
  - Their nominations remain visible but marked as "(Member no longer active)"
  - Votes for them still count
  - They can still win (recognition of past contribution)
  - If they win, points are not awarded (inactive member), but badge and announcement still go through
  - Admin can manually reject their nomination via `shortlistNomination` or select a different winner

### 10.5 Judge is also a nominee

- `addJudge` prevents adding a member who has an active nomination in the same cycle
- `submitNomination` prevents nominating a member who is already a judge in the same cycle
- If detected retroactively (race condition), admin must either remove the judge or reject the nomination

### 10.6 Program deleted during active cycle

- Archiving a program with an active cycle requires admin confirmation
- Active cycle is force-completed with no winner
- All nominations are set to `rejected`
- No points or badges awarded
- No winner announcement post created

### 10.7 Duplicate nominations

- Unique constraint on `(cycleId, nominatorMemberId, nomineeMemberId)` prevents the same nominator from nominating the same person twice in a cycle
- A member CAN be nominated by multiple different people (encouraged)
- Multiple nominations for the same nominee are aggregated in the UI (shown as "Nominated by 5 people" with expandable reasons)

### 10.8 Maximum nominations per member per cycle

- Controlled by `maxNominationsPerMember` on the program (default 1)
- Counted as distinct nominees, not total nominations
- Example: if max is 3, a member can nominate up to 3 different colleagues
- `submitNomination` checks count before inserting

### 10.9 Eligibility rules

- Evaluated at nomination time against the nominee (not the nominator)
- `departments`: nominee's department must be in the list
- `minTenureMonths`: nominee's `employmentStartDate` must be at least N months ago
- `excludeManagers` / `excludeAdmins`: nominee's role must not match
- `specificMemberIds`: if set, only these members can be nominated (overrides all other filters)
- Nominators are not subject to eligibility filters (any active member can nominate)
- Eligibility is advisory at program level; enforced at nomination submission

### 10.10 Concurrent cycle prevention

- Only one active (non-completed) cycle per program at any time
- `startNewCycle` rejects if `currentCycleId` points to a cycle with status != `completed`

---

## 11. Hall of Fame

### 11.1 Data source

- Completed cycles with a winnerId and winnerAnnouncedAt
- Joined with program details and winner member details

### 11.2 Display

- **Grouped by program**: each program has a section with its winners listed chronologically (newest first)
- **Timeline view** (default): vertical timeline with winner cards
- **Grid view** (toggle): card grid, useful for programs with many cycles

### 11.3 Winner card contents

| Field | Source |
|---|---|
| Program name + emoji | award_programs |
| Cycle period | Derived from cycle dates (e.g. "June 2026", "Q2 2026", "2025") |
| Winner name | workspace_members -> users |
| Winner avatar | workspace_members -> users |
| Winner job title | workspace_members.jobTitle |
| Winning reason | award_nominations.reason (the winning nomination) |
| Points awarded | award_programs.pointsForWinner |

### 11.4 Filtering

- **By program**: dropdown with all programs that have at least one completed cycle
- **By time period**: year selector (shows years that have completed cycles)

### 11.5 Access

- All workspace members can view the Hall of Fame
- No admin-only data is shown here

---

## 12. Acceptance Criteria

### Program management

- [ ] Admin can create an award program with name, description, emoji/icon, selection mode, recurrence, eligibility rules, points configuration, and badge association
- [ ] Admin can edit program settings while in draft or active (with no in-progress cycle) status
- [ ] Admin can activate a draft program
- [ ] Admin can pause and resume an active program
- [ ] Admin can archive a program (soft delete)
- [ ] Members cannot see draft or archived programs
- [ ] Program list page shows all active programs with current cycle status
- [ ] Program detail page shows complete cycle information appropriate to user's role

### Cycles

- [ ] Admin can start a new cycle with nomination start/end dates
- [ ] Only one active cycle per program at a time
- [ ] Admin can extend the nomination deadline
- [ ] Admin can manually transition cycle from nominations to voting (open_vote) or judging (judge_panel)
- [ ] Cron job auto-transitions cycles when deadlines pass (with tie/zero-nomination safeguards)
- [ ] Cycle history preserved for recurring programs

### Nominations

- [ ] Members can nominate eligible colleagues with a written justification (min 10, max 2000 chars)
- [ ] Self-nomination blocked unless program allows it
- [ ] Duplicate nomination (same nominator + nominee in same cycle) prevented by unique constraint
- [ ] Maximum nominations per member per cycle enforced
- [ ] Eligibility rules (department, tenure, role exclusions) enforced at submission time
- [ ] Members can withdraw nominations while nominations are open
- [ ] Nominee receives notification when nominated
- [ ] Members can view their nomination history (given and received)

### Voting (open vote mode)

- [ ] All eligible members can vote during the voting period
- [ ] One vote per member per nominee (not per cycle -- members can vote for multiple nominees)
- [ ] Members cannot vote for themselves
- [ ] Vote counts hidden from members during voting; visible to admin
- [ ] Vote counts visible to all after cycle completion
- [ ] Members can remove and re-cast votes during the voting period
- [ ] Vote reminder notification sent 24 hours before deadline

### Judging (judge panel mode)

- [ ] Admin can assign judges to a cycle
- [ ] Judges cannot also be nominees in the same cycle (and vice versa)
- [ ] Judges can view all nominations with full details during judging phase
- [ ] Judges can shortlist nominations
- [ ] Only admin can make the final winner selection
- [ ] Judge assignment triggers notification

### Winner announcement

- [ ] Admin can announce the winner, creating a special feed post with postType `nomination_winner`
- [ ] Feed post displays celebration card with program name, winner details, reason, and points/badge
- [ ] Points awarded to winner and nominees (if configured) at announcement time
- [ ] Badge awarded to winner (if configured) at announcement time
- [ ] Winner receives `award_winner` notification
- [ ] All members receive `award_winner_announced` notification
- [ ] Admin can include a custom message in the announcement
- [ ] Double-announcement prevented (winnerAnnouncedAt check)

### Hall of Fame

- [ ] Dedicated page listing past winners grouped by program
- [ ] Filterable by program and time period
- [ ] Shows winner name, avatar, job title, cycle period, reason, and points awarded
- [ ] Accessible to all workspace members

### Edge cases

- [ ] Zero nominations: cycle stays open, admin notified
- [ ] Vote tie: cycle does not auto-complete, admin notified to break tie
- [ ] Inactive nominee: nominations remain, winner selection still possible, points not awarded to inactive member
- [ ] Program archived during active cycle: cycle force-closed, no winner announced
- [ ] Concurrent cycle prevention enforced
- [ ] Race condition between judge assignment and nomination handled gracefully

### Analytics

- [ ] Admin can view participation rate (nominators / eligible members)
- [ ] Admin can view nomination patterns (department breakdown, top nominators, top nominees)
- [ ] Admin can view vote participation rate (for open_vote programs)
- [ ] Admin can view cycle-over-cycle trends (for recurring programs)
