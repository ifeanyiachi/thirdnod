# Incentives & Challenges — Spec (Product 6 of 6, Recognize Suite)

## 1. Overview

Incentives & Challenges let workspace admins create goal-based activities that members participate in and earn rewards for completing. Unlike nominations (peer-selected) or standard recognition (spontaneous praise), challenges are **objective-based**: admin defines a measurable goal, members work toward it, and the system tracks and rewards completion.

### How Challenges Differ from Other Recognize Products

| Product | Initiated By | Selection | Goal |
|---------|-------------|-----------|------|
| Recognition (nods) | Any member | Peer-to-peer | Thank/praise |
| Nominations | Admin creates category | Peers nominate | Select best candidate |
| **Challenges** | **Admin creates challenge** | **Members self-join** | **Complete measurable objective** |

### Challenge Types

- **Individual** -- each member works toward a personal target (e.g., "Read 3 books this quarter")
- **Team** -- departments or custom teams compete; aggregate progress determines winners (e.g., "Team steps challenge")
- **Habit** -- daily/weekly activity logging over a time period (e.g., "30-day meditation challenge")

### Core Principles

- Admin creates and configures everything -- members only participate
- Progress is measurable: a numeric target that members increment toward
- Time-bound by default, but ongoing challenges are supported
- Completions integrate into the unified nod feed (postType on nods table)
- Rewards come from the workspace points budget

---

## 2. User Stories

### Admin Stories

**US-1:** As a workspace admin, I want to create an individual challenge ("Read 3 books this quarter") so members are incentivized toward professional development.

**US-2:** As a workspace admin, I want to create a team challenge ("Department steps challenge") so departments compete and build team spirit.

**US-3:** As a workspace admin, I want to create a wellness habit challenge ("30-day meditation") with daily check-ins so members build healthy habits.

**US-4:** As a workspace admin, I want to view participation and completion rates for each challenge so I can measure program effectiveness.

**US-5:** As a workspace admin, I want to end a challenge early (e.g., company pivot) and have the system handle partial completions gracefully.

**US-6:** As a workspace admin, I want to create an ongoing challenge (no end date) that members can join at any time, so evergreen goals remain available.

**US-7:** As a workspace admin, I want to require approval for progress logs on certain challenges, so I can verify completion evidence before it counts.

**US-8:** As a workspace admin, I want to restrict challenge eligibility to specific departments, so I can run targeted programs.

### Member Stories

**US-9:** As a member, I want to browse available challenges and see each one's goal, reward, and my current progress, so I can decide which to join.

**US-10:** As a member, I want to join a challenge and start tracking my progress toward the goal.

**US-11:** As a member, I want to log daily progress for a habit challenge (with an optional note and photo evidence), so my activity is recorded.

**US-12:** As a member, I want to receive a celebration and badge/points when I complete a challenge, and have it announced in the feed.

**US-13:** As a member, I want to see a team leaderboard for team challenges, so I can track how my department/team is doing.

**US-14:** As a member, I want to see "My active challenges" on my dashboard with progress bars, so I remember what I'm working toward.

---

## 3. Database Schema Changes

### New Enums

```typescript
// src/lib/db/schema/enums.ts

export const challengeTypeEnum = pgEnum('challenge_type', [
  'individual',
  'team',
  'habit',
])

export const challengeStatusEnum = pgEnum('challenge_status', [
  'draft',
  'active',
  'completed',
  'archived',
])

export const challengeTrackingModeEnum = pgEnum('challenge_tracking_mode', [
  'self_report',
  'admin_verify',
  'automatic',
])

export const challengeParticipantStatusEnum = pgEnum('challenge_participant_status', [
  'active',
  'completed',
  'withdrawn',
])
```

### New Tables

```typescript
// src/lib/db/schema/challenges.ts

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

// ── challenges ──────────────────────────────────────────────────────

export const challenges = pgTable('challenges', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id')
    .notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: varchar({ length: 255 }).notNull(),
  description: text(),
  imageUrl: varchar('image_url', { length: 500 }),

  // Type & status
  challengeType: challengeTypeEnum('challenge_type').notNull().default('individual'),
  status: challengeStatusEnum().notNull().default('draft'),

  // Timing
  startDate: timestamp('start_date').notNull(),
  endDate: timestamp('end_date'),
  isOngoing: boolean('is_ongoing').default(false),

  // Goal definition
  goalDescription: text('goal_description'),
  goalMetric: varchar('goal_metric', { length: 100 }),  // e.g., "books read", "steps walked"
  goalTarget: integer('goal_target').notNull(),          // e.g., 3, 10000, 20

  // Tracking & approval
  trackingMode: challengeTrackingModeEnum('tracking_mode').notNull().default('self_report'),
  approvalRequired: boolean('approval_required').default(false),

  // Rewards
  pointsReward: integer('points_reward').notNull().default(0),
  participationPoints: integer('participation_points').default(0),
  teamWinnerBonusPoints: integer('team_winner_bonus_points').default(0),
  badgeDefinitionId: uuid('badge_definition_id'),
  // FK to badge_definitions omitted — will reference once badges table exists

  // Eligibility
  maxParticipants: integer('max_participants'),
  departmentFilter: text('department_filter').array(),   // restrict to these departments; null = all

  // Ownership
  createdByMemberId: uuid('created_by_member_id')
    .notNull()
    .references(() => workspaceMembers.id, { onDelete: 'restrict' }),

  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  index('idx_challenges_workspace_id').on(t.workspaceId),
  index('idx_challenges_status').on(t.status),
  index('idx_challenges_workspace_status').on(t.workspaceId, t.status),
])

// ── challenge_participants ──────────────────────────────────────────

export const challengeParticipants = pgTable('challenge_participants', {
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
  feedPostId: uuid('feed_post_id')
    .references(() => nods.id, { onDelete: 'set null' }),
}, (t) => [
  unique('uq_challenge_participant').on(t.challengeId, t.memberId),
  index('idx_challenge_participants_challenge').on(t.challengeId),
  index('idx_challenge_participants_member').on(t.memberId),
])

// ── challenge_progress_logs ─────────────────────────────────────────

export const challengeProgressLogs = pgTable('challenge_progress_logs', {
  id: uuid().primaryKey().defaultRandom(),
  participantId: uuid('participant_id')
    .notNull()
    .references(() => challengeParticipants.id, { onDelete: 'cascade' }),
  progressValue: integer('progress_value').notNull().default(1),
  note: text(),
  evidenceUrl: varchar('evidence_url', { length: 500 }),
  loggedAt: timestamp('logged_at').defaultNow(),
  approvedAt: timestamp('approved_at'),
  approvedByMemberId: uuid('approved_by_member_id')
    .references(() => workspaceMembers.id, { onDelete: 'set null' }),
  rejectedAt: timestamp('rejected_at'),
  rejectedByMemberId: uuid('rejected_by_member_id')
    .references(() => workspaceMembers.id, { onDelete: 'set null' }),
}, (t) => [
  index('idx_progress_logs_participant').on(t.participantId),
  index('idx_progress_logs_logged_at').on(t.loggedAt),
])

// ── challenge_teams ─────────────────────────────────────────────────

export const challengeTeams = pgTable('challenge_teams', {
  id: uuid().primaryKey().defaultRandom(),
  challengeId: uuid('challenge_id')
    .notNull()
    .references(() => challenges.id, { onDelete: 'cascade' }),
  teamName: varchar('team_name', { length: 255 }).notNull(),
  department: varchar({ length: 255 }),
  totalProgress: integer('total_progress').notNull().default(0),
}, (t) => [
  index('idx_challenge_teams_challenge').on(t.challengeId),
  unique('uq_challenge_team_name').on(t.challengeId, t.teamName),
])

// ── challenge_team_members ──────────────────────────────────────────

export const challengeTeamMembers = pgTable('challenge_team_members', {
  id: uuid().primaryKey().defaultRandom(),
  challengeTeamId: uuid('challenge_team_id')
    .notNull()
    .references(() => challengeTeams.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id')
    .notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
}, (t) => [
  unique('uq_challenge_team_member').on(t.challengeTeamId, t.memberId),
  index('idx_challenge_team_members_team').on(t.challengeTeamId),
])
```

### Schema Barrel Export

Add to `src/lib/db/schema/index.ts`:

```typescript
export * from './challenges'
```

---

## 4. Server Functions

File: `src/lib/workspace-challenges.functions.ts`

### Admin Functions (workspace_admin role required)

```typescript
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { db } from '@/lib/db'
import {
  challenges,
  challengeParticipants,
  challengeProgressLogs,
  challengeTeams,
  challengeTeamMembers,
} from '@/lib/db/schema'
import { eq, and, desc, count, sql } from 'drizzle-orm'

// ── createChallenge ─────────────────────────────────────────────────

const createChallengeSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  challengeType: z.enum(['individual', 'team', 'habit']),
  startDate: z.string().datetime(),
  endDate: z.string().datetime().optional(),
  isOngoing: z.boolean().default(false),
  goalDescription: z.string().optional(),
  goalMetric: z.string().max(100).optional(),
  goalTarget: z.number().int().positive(),
  trackingMode: z.enum(['self_report', 'admin_verify', 'automatic']).default('self_report'),
  approvalRequired: z.boolean().default(false),
  pointsReward: z.number().int().min(0).default(0),
  participationPoints: z.number().int().min(0).default(0),
  teamWinnerBonusPoints: z.number().int().min(0).default(0),
  badgeDefinitionId: z.string().uuid().optional(),
  maxParticipants: z.number().int().positive().optional(),
  departmentFilter: z.array(z.string()).optional(),
})

export const createChallenge = createServerFn({ method: 'POST' })
  .validator(createChallengeSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace_admin via getSession + workspaceMembers lookup
    // 2. Validate: if isOngoing=true, endDate must be null
    // 3. Validate: if challengeType='team', teamWinnerBonusPoints should be set
    // 4. Validate: endDate > startDate when both provided
    // 5. Insert into challenges with status='draft', createdByMemberId=caller
    // 6. Return created challenge
  })

// ── updateChallenge ─────────────────────────────────────────────────

const updateChallengeSchema = z.object({
  challengeId: z.string().uuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  imageUrl: z.string().url().nullable().optional(),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().nullable().optional(),
  isOngoing: z.boolean().optional(),
  goalDescription: z.string().optional(),
  goalMetric: z.string().max(100).optional(),
  goalTarget: z.number().int().positive().optional(),
  trackingMode: z.enum(['self_report', 'admin_verify', 'automatic']).optional(),
  approvalRequired: z.boolean().optional(),
  pointsReward: z.number().int().min(0).optional(),
  participationPoints: z.number().int().min(0).optional(),
  teamWinnerBonusPoints: z.number().int().min(0).optional(),
  badgeDefinitionId: z.string().uuid().nullable().optional(),
  maxParticipants: z.number().int().positive().nullable().optional(),
  departmentFilter: z.array(z.string()).nullable().optional(),
  status: z.enum(['draft', 'active', 'completed', 'archived']).optional(),
})

export const updateChallenge = createServerFn({ method: 'POST' })
  .validator(updateChallengeSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace_admin
    // 2. Fetch challenge, verify it belongs to caller's workspace
    // 3. If status changing to 'active': validate startDate/endDate, goal settings
    // 4. If challenge already has participants, restrict changes to: name, description,
    //    imageUrl, endDate (extend only), pointsReward (increase only)
    // 5. Update challenge, set updatedAt = now()
    // 6. Return updated challenge
  })

// ── deleteChallenge (archive) ───────────────────────────────────────

const deleteChallengeSchema = z.object({
  challengeId: z.string().uuid(),
})

export const deleteChallenge = createServerFn({ method: 'POST' })
  .validator(deleteChallengeSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace_admin
    // 2. Set status = 'archived'
    // 3. If challenge was 'active', handle active participants:
    //    - Award participationPoints to all active participants
    //    - Set participant status to 'withdrawn'
    // 4. Return success
  })

// ── getChallenges ───────────────────────────────────────────────────

const getChallengesSchema = z.object({
  workspaceId: z.string().uuid(),
  status: z.enum(['draft', 'active', 'completed', 'archived']).optional(),
})

export const getChallenges = createServerFn({ method: 'GET' })
  .validator(getChallengesSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is member of workspace
    // 2. Select challenges with participation counts (subquery):
    //    - totalParticipants: count of challengeParticipants
    //    - completedParticipants: count where status='completed'
    // 3. If caller is not admin, exclude 'draft' challenges
    // 4. Order by: active first, then by startDate desc
    // 5. Return challenges with counts
  })

// ── getChallenge (detail) ───────────────────────────────────────────

const getChallengeSchema = z.object({
  challengeId: z.string().uuid(),
})

export const getChallenge = createServerFn({ method: 'GET' })
  .validator(getChallengeSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is member of challenge's workspace
    // 2. Fetch challenge with:
    //    - Participant list (name, avatar, progress, status, completedAt)
    //    - If team challenge: teams with members and totalProgress
    //    - Caller's own participation record (if any)
    //    - Recent progress logs (last 20)
    // 3. Return full challenge detail
  })

// ── completeChallenge ───────────────────────────────────────────────

const completeChallengeSchema = z.object({
  challengeId: z.string().uuid(),
})

export const completeChallenge = createServerFn({ method: 'POST' })
  .validator(completeChallengeSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace_admin
    // 2. Set challenge status = 'completed'
    // 3. For each participant with status='active' who met goalTarget:
    //    - Set participant status = 'completed', completedAt = now()
    //    - Award pointsReward via pointsTransactions
    //    - Award badge if badgeDefinitionId set
    //    - Create feed nod (postType = 'challenge_completion')
    //    - Send notification
    // 4. For team challenges:
    //    - Determine winning team (highest totalProgress)
    //    - Award teamWinnerBonusPoints to winning team members
    // 5. Award participationPoints to all active participants (who didn't complete)
    // 6. Set remaining active participants to 'withdrawn'
    // 7. Return summary: { completed: N, participated: N, winningTeam?: string }
  })

// ── approveProgressLog ──────────────────────────────────────────────

const approveProgressLogSchema = z.object({
  progressLogId: z.string().uuid(),
})

export const approveProgressLog = createServerFn({ method: 'POST' })
  .validator(approveProgressLogSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace_admin
    // 2. Fetch log, verify challenge belongs to caller's workspace
    // 3. Verify log not already approved or rejected
    // 4. Set approvedAt = now(), approvedByMemberId = caller
    // 5. Update participant's currentProgress += log.progressValue
    // 6. If currentProgress >= goalTarget:
    //    - Set participant status = 'completed', completedAt = now()
    //    - Award pointsReward, badge, create feed nod, send notification
    // 7. For team challenges: update challengeTeams.totalProgress
    // 8. Return updated participant progress
  })

// ── rejectProgressLog ───────────────────────────────────────────────

const rejectProgressLogSchema = z.object({
  progressLogId: z.string().uuid(),
  reason: z.string().max(500).optional(),
})

export const rejectProgressLog = createServerFn({ method: 'POST' })
  .validator(rejectProgressLogSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is workspace_admin
    // 2. Set rejectedAt = now(), rejectedByMemberId = caller
    // 3. Send notification to participant with optional reason
    // 4. Return success
  })

### Participation Functions (any workspace member)

// ── joinChallenge ───────────────────────────────────────────────────

const joinChallengeSchema = z.object({
  challengeId: z.string().uuid(),
  challengeTeamId: z.string().uuid().optional(),  // required for team challenges
})

export const joinChallenge = createServerFn({ method: 'POST' })
  .validator(joinChallengeSchema)
  .handler(async ({ data }) => {
    // 1. Get session, resolve memberId from workspaceMembers
    // 2. Verify challenge is 'active'
    // 3. Verify member not already participating
    // 4. If maxParticipants set, verify not at capacity
    // 5. If departmentFilter set, verify member's department is in list
    // 6. Insert challengeParticipants row (status='active', currentProgress=0)
    // 7. If team challenge and challengeTeamId provided:
    //    - Insert challengeTeamMembers row
    // 8. Award participationPoints if configured (immediate on join)
    // 9. Return participant record
  })

// ── withdrawFromChallenge ───────────────────────────────────────────

const withdrawSchema = z.object({
  challengeId: z.string().uuid(),
})

export const withdrawFromChallenge = createServerFn({ method: 'POST' })
  .validator(withdrawSchema)
  .handler(async ({ data }) => {
    // 1. Get session, resolve participant record
    // 2. Verify participant status is 'active'
    // 3. Set status = 'withdrawn'
    // 4. Remove from challenge_team_members if applicable
    // 5. Recalculate team totalProgress if applicable
    // 6. Return success
  })

// ── logProgress ─────────────────────────────────────────────────────

const logProgressSchema = z.object({
  challengeId: z.string().uuid(),
  progressValue: z.number().int().positive().default(1),
  note: z.string().max(1000).optional(),
  evidenceUrl: z.string().url().optional(),
})

export const logProgress = createServerFn({ method: 'POST' })
  .validator(logProgressSchema)
  .handler(async ({ data }) => {
    // 1. Get session, resolve participant record
    // 2. Verify participant status is 'active'
    // 3. Verify challenge status is 'active'
    // 4. For habit challenges: check no duplicate log for today (one per day)
    // 5. Insert challengeProgressLogs row
    // 6. If trackingMode is 'self_report' and NOT approvalRequired:
    //    - Immediately update participant.currentProgress += progressValue
    //    - Cap at goalTarget (don't exceed 100%)
    //    - If currentProgress >= goalTarget: trigger completion flow
    // 7. If approvalRequired or trackingMode is 'admin_verify':
    //    - Leave currentProgress unchanged until admin approves
    //    - Notify workspace admins of pending approval
    // 8. For team challenges: update challengeTeams.totalProgress
    // 9. Check milestone notifications (50%, 75%)
    // 10. Return updated progress
  })

// ── getMyProgress ───────────────────────────────────────────────────

const getMyProgressSchema = z.object({
  challengeId: z.string().uuid(),
})

export const getMyProgress = createServerFn({ method: 'GET' })
  .validator(getMyProgressSchema)
  .handler(async ({ data }) => {
    // 1. Get session, resolve participant record
    // 2. Fetch participant with progress logs (ordered by loggedAt desc)
    // 3. Calculate: progressPercent, remainingToGoal, streakDays (for habit)
    // 4. Return { participant, logs, stats }
  })

// ── getMyChallenges ─────────────────────────────────────────────────

const getMyChallengesSchema = z.object({
  workspaceId: z.string().uuid(),
  status: z.enum(['active', 'completed', 'withdrawn']).optional(),
})

export const getMyChallenges = createServerFn({ method: 'GET' })
  .validator(getMyChallengesSchema)
  .handler(async ({ data }) => {
    // 1. Get session, resolve memberId
    // 2. Join challengeParticipants -> challenges
    // 3. Filter by participant status if provided
    // 4. Include: challenge name, type, goalTarget, currentProgress, progressPercent
    // 5. Order: active first, then by joinedAt desc
    // 6. Return list
  })

### Team Challenge Functions

// ── createChallengeTeam ─────────────────────────────────────────────

const createChallengeTeamSchema = z.object({
  challengeId: z.string().uuid(),
  teamName: z.string().min(1).max(255),
  department: z.string().max(255).optional(),
})

export const createChallengeTeam = createServerFn({ method: 'POST' })
  .validator(createChallengeTeamSchema)
  .handler(async ({ data }) => {
    // 1. Verify challenge is type='team' and status='active' or 'draft'
    // 2. Verify caller is workspace_admin OR challenge allows member-created teams
    // 3. Verify team name is unique within challenge
    // 4. If department provided, optionally auto-add members from that department
    // 5. Insert challengeTeams row
    // 6. Return team
  })

// ── joinChallengeTeam ───────────────────────────────────────────────

const joinChallengeTeamSchema = z.object({
  challengeTeamId: z.string().uuid(),
})

export const joinChallengeTeam = createServerFn({ method: 'POST' })
  .validator(joinChallengeTeamSchema)
  .handler(async ({ data }) => {
    // 1. Get session, verify member is a participant in the parent challenge
    // 2. Verify member is not already on a team for this challenge
    // 3. Insert challengeTeamMembers row
    // 4. Return success
  })

// ── getTeamProgress ─────────────────────────────────────────────────

const getTeamProgressSchema = z.object({
  challengeId: z.string().uuid(),
})

export const getTeamProgress = createServerFn({ method: 'GET' })
  .validator(getTeamProgressSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is member of challenge's workspace
    // 2. Fetch all teams for this challenge with:
    //    - teamName, department, totalProgress, memberCount
    //    - Top 3 contributors per team
    // 3. Order by totalProgress desc (leaderboard)
    // 4. Return teams
  })

### Feed Integration

// ── getChallengeCompletions ─────────────────────────────────────────

const getChallengeCompletionsSchema = z.object({
  workspaceId: z.string().uuid(),
  limit: z.number().int().positive().default(20),
  cursor: z.string().datetime().optional(),
})

export const getChallengeCompletions = createServerFn({ method: 'GET' })
  .validator(getChallengeCompletionsSchema)
  .handler(async ({ data }) => {
    // 1. Verify caller is member of workspace
    // 2. Query nods where postType = 'challenge_completion' for this workspace
    // 3. Join with challengeParticipants -> challenges for challenge metadata
    // 4. Cursor-based pagination on completedAt
    // 5. Return completions with challenge name, member info, achievement text
  })
```

---

## 5. UI/UX Flow

### Challenges List Page (`/workspace/:slug/challenges`)

- Card grid layout, one card per challenge
- Each card shows: challenge image (or default icon per type), name, challenge type badge, date range, goal summary ("Read 3 books"), participant count, progress bar (aggregate or personal)
- Filter tabs: All | Active | Completed | My Challenges
- Admin sees a "+ Create Challenge" button and "Draft" tab
- Cards link to challenge detail page

### Challenge Detail Page (`/workspace/:slug/challenges/:id`)

- Hero section: image, name, description, type badge, status badge
- Stats row: participants, completions, time remaining
- Rules section: goal description, metric, target, tracking mode, rewards (points + badge preview)
- **My Progress** panel (if participating): progress bar, current/target, log button, recent logs
- **Participants** tab: list of participants with avatars, progress bars, completion status
- **Teams** tab (team challenges only): leaderboard of teams ranked by totalProgress, expandable to show members
- **Activity** tab: recent progress logs across all participants (admin view) or own logs (member view)
- Join/withdraw button (context-dependent)

### Join Challenge Modal

- Challenge name, goal, rewards, and time commitment summary
- For team challenges: team selection dropdown or "auto-assign by department"
- Department eligibility check (show error if member's department is not in filter)
- Confirm button

### Progress Logging Form

- Appears inline on the challenge detail page or as a bottom-sheet on mobile
- Numeric input for progressValue (default 1; for habit challenges, locked at 1)
- Text area for note (optional, max 1000 chars)
- Photo/evidence upload (optional, uses existing R2 upload flow)
- "Log Progress" button
- If approval required: info banner "Your progress will count after admin approval"

### Challenge Completion Celebration

- Full-screen confetti animation (lightweight, 2-second duration)
- Challenge name + "Completed!" heading
- Points awarded callout
- Badge awarded display (if applicable)
- "Share to Feed" is automatic (nod created with postType = 'challenge_completion')
- CTA: "View More Challenges"

### Admin Challenge Creation Form

Multi-step wizard:

1. **Basics**: Name, description, image upload, challenge type
2. **Goal**: Goal description, metric label, target number, tracking mode, approval toggle
3. **Timing**: Start date, end date (or toggle "Ongoing"), auto-activate option
4. **Rewards**: Points reward, participation points, team bonus (if team type), badge selection
5. **Eligibility**: Max participants, department filter (multi-select)
6. **Review**: Summary of all settings, "Save as Draft" or "Activate" buttons

### Challenge Completion Card in Feed

- Distinct visual treatment: trophy/medal icon, challenge gradient border
- Member avatar + name + "completed" + challenge name
- Achievement description: "Read 3 of 3 books"
- Points and badge awarded
- Celebrate button (heart/clap reactions using existing reaction system)

### Dashboard Widget: My Active Challenges

- Compact card list (max 3 shown, "View all" link)
- Each card: challenge name, mini progress bar, "X of Y" count
- Tap to navigate to challenge detail

### Team Challenge Leaderboard

- Ranked list of teams with position medal (gold/silver/bronze for top 3)
- Team name, department, totalProgress bar, member count
- Expandable: show team members with individual progress
- Highlight current user's team

---

## 6. Challenge Types Deep Dive

### Individual Challenges

- Each member works toward a **personal** instance of the goal
- Progress tracked per `challengeParticipants.currentProgress`
- Every member who reaches `goalTarget` earns the full `pointsReward`
- No competition element -- everyone can win
- Example: "Complete 5 online courses" -- each member tracks their own 5

### Team Challenges

- Members form or join teams (by department or custom grouping)
- Individual progress logs still tracked per member
- Team progress = sum of all member progress (aggregated in `challengeTeams.totalProgress`)
- **Winning team**: team with highest `totalProgress` when challenge completes
- Rewards structure:
  - All individual members who reach `goalTarget` get `pointsReward`
  - Members of the winning team get `teamWinnerBonusPoints` on top
- Ties broken by: earlier average completion time (first team to hit the aggregate wins)
- Individual members on the losing team who personally completed the goal still get their `pointsReward`

### Habit Challenges

- Goal = complete an activity N times over the challenge period
- `goalTarget` = number of required completions (e.g., 20 out of 30 days)
- Progress logging is binary per day: did it or didn't (progressValue always 1)
- **Duplicate prevention**: max one progress log per participant per calendar day
- Streak tracking (computed, not stored):
  - Current streak: consecutive days with a log entry
  - Longest streak: max consecutive days during the challenge
  - Computed from `challengeProgressLogs.loggedAt` timestamps
- Visual calendar/heatmap: show each day of the challenge period, colored by activity
  - Green = logged, gray = missed, future = dimmed
  - Display in challenge detail "My Progress" panel
- Habit challenges are always individual (not team-based)

---

## 7. Progress Tracking Modes

### Self-Report (`self_report`)

- Member logs their own progress via the progress logging form
- **Without approval**: progress counts immediately. `currentProgress` is updated on log submission. Completion triggers automatically when target is reached.
- **With approval** (`approvalRequired = true`): progress is logged but does NOT increment `currentProgress` until an admin approves the log entry. Pending logs shown in admin's challenge detail view with approve/reject actions.

### Admin Verify (`admin_verify`)

- Member submits progress (same form), but it always requires admin approval
- Functionally identical to `self_report` + `approvalRequired = true`
- Semantic distinction: `admin_verify` signals that every entry must be checked, while `self_report` + `approvalRequired` is an optional safeguard
- Admin sees pending progress logs with evidence (if uploaded) and approves/rejects

### Automatic (`automatic`)

- Reserved for future integration with external systems (Slack activity, HRIS data, fitness APIs)
- For now: schema supports the enum value, but UI shows it as "Coming Soon" and prevents selection
- When implemented: a webhook or cron job would call an internal function to log progress on behalf of the member

### Approval Workflow Detail

1. Member submits progress log
2. Log inserted with `approvedAt = null`
3. Notification sent to workspace admins: "New progress log pending approval for [challenge]"
4. Admin navigates to challenge detail > Activity tab > filters "Pending"
5. Admin sees: member name, progress value, note, evidence (clickable image/link), logged date
6. Admin clicks Approve or Reject
7. Approve: sets `approvedAt`, increments `currentProgress`, checks completion
8. Reject: sets `rejectedAt`, sends notification to member with optional reason

---

## 8. Points & Badge Integration

### Points Flow

All challenge-related points come from the workspace's points budget via `pointsTransactions`.

| Event | Points | Transaction Type | Condition |
|-------|--------|-----------------|-----------|
| Join challenge | `participationPoints` | `challenge_participation` | On join (if > 0) |
| Complete challenge | `pointsReward` | `challenge_completion` | currentProgress >= goalTarget |
| Win team challenge | `teamWinnerBonusPoints` | `challenge_team_win` | On winning team at challenge end |
| Early termination | `participationPoints` | `challenge_participation` | Admin archives active challenge |

New `pointsTxTypeEnum` values needed:
- `challenge_participation`
- `challenge_completion`
- `challenge_team_win`

Points go to `pointsRedeemableBalance` on `workspaceMembers` (not allowance).

### Badge Integration

- `challenges.badgeDefinitionId` references a badge definition (once badges table exists)
- On completion, badge is awarded to the member
- Badge appears on the member's profile and in the feed completion announcement
- If no badge is configured, only points are awarded
- Same badge can be used across multiple challenges

---

## 9. Notifications

All notifications use the existing `notifications` table with `notificationTypeEnum`. New enum values needed:

| Notification Type | Trigger | Recipient | Title | Body (template) |
|---|---|---|---|---|
| `challenge_available` | Challenge status set to 'active' | All eligible members | New Challenge | "{challenge.name}" is now available. Join and start earning rewards! |
| `challenge_starting_soon` | Cron: 24h before startDate for future-dated challenges | All eligible members | Challenge Starting Soon | "{challenge.name}" begins tomorrow |
| `challenge_progress_milestone` | currentProgress hits 50% or 75% of goalTarget | Participant | Milestone Reached | You're {percent}% of the way to completing "{challenge.name}" |
| `challenge_ending_soon` | Cron: 48h before endDate | Active participants | Challenge Ending Soon | "{challenge.name}" ends in 2 days. You're at {progress}/{target} |
| `challenge_completed` | Participant reaches goalTarget | Participant | Challenge Completed | Congratulations! You completed "{challenge.name}" and earned {points} points |
| `challenge_team_standings` | Cron: weekly on Monday for active team challenges | All participants | Team Standings Update | Your team "{teamName}" is in {position} place in "{challenge.name}" |
| `challenge_progress_approved` | Admin approves a progress log | Participant | Progress Approved | Your progress for "{challenge.name}" has been approved |
| `challenge_progress_rejected` | Admin rejects a progress log | Participant | Progress Rejected | Your progress for "{challenge.name}" was not approved. {reason} |
| `challenge_team_won` | Team challenge completed, winning team determined | Winning team members | Your Team Won! | Your team "{teamName}" won "{challenge.name}"! Bonus: {bonusPoints} points |

### Notification Preferences

Each new notification type should be added to `notificationPreferences` defaults so members can opt out of specific challenge notifications.

---

## 10. Edge Cases & Validation

### Creation Validation

- `goalTarget` must be >= 1 (reject 0 or negative)
- `endDate` must be after `startDate` when both are set
- `isOngoing = true` requires `endDate` to be null
- `challengeType = 'habit'` forces `trackingMode` to `self_report` (no automatic for habits)
- `departmentFilter` must contain at least one department that has members (warn, don't block)
- `evidenceUrl` validated as a valid URL format (https:// prefix required)
- `pointsReward` must not exceed workspace's available points budget (warn admin)

### Participation Edge Cases

- **Challenge with no participants at end date**: complete normally, no rewards distributed. Log as zero participation in analytics.
- **Member completes after end date**: no grace period. If endDate passes, active participants are frozen. Admin must explicitly `completeChallenge` to finalize. Progress logs after endDate are rejected with a message.
- **Team challenge with uneven team sizes**: totalProgress is raw aggregate (not averaged). This rewards larger teams. Alternative: admin can cap team size via `maxParticipants` (applied per team). Document this trade-off in the creation wizard tooltip.
- **Member joins challenge late**: no pro-rated target. Full `goalTarget` applies regardless of join date. The challenge detail shows time remaining, so members can make an informed decision.
- **Progress exceeds target**: cap `currentProgress` at `goalTarget`. Additional progress logs are accepted (for tracking) but do not increment past the target. `progressPercent` is capped at 100%.
- **Challenge deleted (archived) while active**: award `participationPoints` to all active participants, set their status to 'withdrawn', send notification explaining early termination. Do not award `pointsReward` (goal not met).
- **Member leaves workspace during active challenge**: `workspaceMembers` cascade delete removes `challengeParticipants` row. Team totalProgress should be recalculated (trigger or application-level).
- **Duplicate progress logs for habit challenges**: enforce max one log per participant per calendar day (UTC). Return error "You've already logged progress for today" if a second log is attempted.
- **Auto-completion check timing**: when `completeChallenge` is called or when a cron job runs at endDate, not on each progress log (to avoid race conditions). Exception: individual completions trigger on each approved progress log.

### Data Integrity

- `challengeParticipants` has unique constraint on `(challengeId, memberId)` -- prevents double joins
- `challengeTeamMembers` has unique constraint on `(challengeTeamId, memberId)` -- one team per challenge
- Cascading deletes from `challenges` clean up all child records
- `feedPostId` on `challengeParticipants` uses `set null` on delete -- feed post can be removed independently

---

## 11. Analytics

Analytics data is derived from existing tables. No new analytics-specific tables needed.

### Metrics

- **Participation rate**: `challengeParticipants count / eligible members count` per challenge
- **Completion rate**: `completed participants / total participants` per challenge
- **Completion rate by type**: aggregate completion rates grouped by `challengeType`
- **Most popular challenges**: challenges ranked by participant count
- **Department engagement**: participation and completion counts grouped by member department
- **Points distributed via challenges**: sum of `pointsTransactions` where type in (`challenge_completion`, `challenge_team_win`, `challenge_participation`)
- **Average time to completion**: mean of `(completedAt - joinedAt)` for completed participants
- **Streak statistics** (habit challenges): average longest streak, members with perfect streaks

### Admin Dashboard Queries

These are read-only aggregation queries, implemented as server functions in `workspace-challenges.functions.ts` or a separate `workspace-challenge-analytics.functions.ts` if the file becomes too large.

```typescript
export const getChallengeAnalytics = createServerFn({ method: 'GET' })
  .validator(z.object({ workspaceId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // Return: totalChallenges, activeChallenges, avgParticipationRate,
    //         avgCompletionRate, totalPointsDistributed, topChallenges
  })

export const getChallengeDepartmentBreakdown = createServerFn({ method: 'GET' })
  .validator(z.object({ workspaceId: z.string().uuid() }))
  .handler(async ({ data }) => {
    // Return: [{ department, participationCount, completionCount, completionRate }]
  })
```

---

## 12. Acceptance Criteria

### Challenge CRUD (Admin)

- [ ] Admin can create a challenge with all fields (name, description, image, type, dates, goal, tracking mode, rewards, eligibility)
- [ ] Challenge is created in 'draft' status by default
- [ ] Admin can update a draft challenge's settings
- [ ] Admin can activate a draft challenge (status -> 'active')
- [ ] Admin cannot change goalTarget or challengeType after participants have joined
- [ ] Admin can extend endDate on an active challenge
- [ ] Admin can archive (soft-delete) a challenge; active participants receive participationPoints and are withdrawn
- [ ] Admin can view all challenges for their workspace with participation counts
- [ ] Non-admin members cannot see 'draft' challenges

### Participation

- [ ] Member can browse active challenges for their workspace
- [ ] Member can join an active challenge
- [ ] Member cannot join a challenge if it is at maxParticipants capacity
- [ ] Member cannot join a challenge if their department is not in departmentFilter
- [ ] Member can withdraw from a challenge
- [ ] Withdrawn member's data is preserved (not deleted)
- [ ] Member cannot join the same challenge twice (unique constraint enforced)

### Progress Tracking

- [ ] Member can log progress with a numeric value, optional note, and optional evidence URL
- [ ] For self_report without approval: progress increments immediately
- [ ] For self_report with approval or admin_verify: progress is pending until admin approves
- [ ] Admin can approve a pending progress log; participant's currentProgress is incremented
- [ ] Admin can reject a pending progress log with optional reason; participant is notified
- [ ] Progress is capped at goalTarget (cannot exceed 100%)
- [ ] Habit challenges allow max one progress log per participant per calendar day
- [ ] Progress logs after challenge endDate are rejected

### Completion

- [ ] When currentProgress >= goalTarget, participant status is set to 'completed'
- [ ] Completed participant receives pointsReward via pointsTransactions
- [ ] Completed participant receives badge (if badgeDefinitionId configured)
- [ ] A feed nod (postType = 'challenge_completion') is created for each completion
- [ ] Completion celebration UI displays confetti, points, and badge
- [ ] Admin can manually complete a challenge (status -> 'completed'), finalizing all participants

### Team Challenges

- [ ] Admin can create a team challenge (challengeType = 'team')
- [ ] Teams can be created by admin (or auto-generated by department)
- [ ] Members join a team when joining a team challenge
- [ ] Individual progress logs aggregate to team totalProgress
- [ ] Team leaderboard displays teams ranked by totalProgress
- [ ] On challenge completion, winning team members receive teamWinnerBonusPoints
- [ ] Individual members on any team who met goalTarget still receive pointsReward

### Habit Challenges

- [ ] Habit challenges enforce one log per day per participant
- [ ] Streak tracking is computed and displayed (current streak, longest streak)
- [ ] Calendar/heatmap view shows daily activity for the challenge period
- [ ] Goal is expressed as "N completions" (e.g., "20 out of 30 days")

### Feed Integration

- [ ] Challenge completions appear in the workspace feed with distinct visual treatment
- [ ] Feed card shows challenge name, member name, achievement summary, and rewards
- [ ] Existing feed reactions work on challenge completion posts

### Notifications

- [ ] Members are notified when a new challenge becomes active (if eligible)
- [ ] Participants are notified at 50% and 75% progress milestones
- [ ] Participants are notified 48 hours before challenge end date
- [ ] Participants are notified on completion
- [ ] Participants are notified when progress is approved or rejected
- [ ] Team challenge participants receive weekly standings updates
- [ ] Winning team members are notified of their win
- [ ] All challenge notification types can be toggled in notification preferences

### Analytics

- [ ] Admin can view participation rate per challenge
- [ ] Admin can view completion rate per challenge and by challenge type
- [ ] Admin can view department-level engagement breakdown
- [ ] Admin can view total points distributed via challenges

### Edge Cases

- [ ] Challenge with zero participants at end date completes gracefully (no errors, no rewards)
- [ ] Archived active challenge awards participation points and withdraws participants
- [ ] Member leaving workspace cascades to remove their challenge participation
- [ ] Team totalProgress is recalculated when a member is removed
- [ ] Automatic tracking mode is visible in the schema but disabled in UI ("Coming Soon")
