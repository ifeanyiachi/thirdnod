# Incentives & Challenges — Implementation Plan

Spec: `knowledge/recognize/06-incentives-challenges.md`

## Status

| Phase | Description | Status |
|-------|-------------|--------|
| 1 | Schema & Enums | Done (pending db:push) |
| 2 | Core Server Functions (Admin CRUD + Participation) | Done |
| 3 | Progress Tracking & Completion Logic | Done |
| 4 | Team Challenge Logic | Done |
| 5 | Challenges List & Detail UI | Done |
| 6 | Admin Creation Wizard UI | Done |
| 7 | Progress Logging, Celebrations & Feed Cards | Done |
| 8 | Dashboard Widget, Notifications & Analytics | Done |

---

## Phase 1 — Schema & Enums

**Goal:** All database tables, enums, and relations in place. Schema pushed to Neon.

**Already done:**
- Added 4 challenge enums to `enums.ts`: `challengeTypeEnum`, `challengeStatusEnum`, `challengeTrackingModeEnum`, `challengeParticipantStatusEnum`
- Added 3 `pointsTxType` values: `challenge_participation`, `challenge_completion`, `challenge_team_win`

**Remaining:**
- [ ] Add 9 notification type enum values: `challenge_available`, `challenge_starting_soon`, `challenge_progress_milestone`, `challenge_ending_soon`, `challenge_completed`, `challenge_team_standings`, `challenge_progress_approved`, `challenge_progress_rejected`, `challenge_team_won`
- [ ] Create `src/lib/db/schema/challenges.ts` with 5 tables:
  - `challenges` — main table (workspace, name, type, status, dates, goal, tracking, rewards, eligibility, ownership)
  - `challengeParticipants` — member enrollment + progress (unique on challengeId+memberId)
  - `challengeProgressLogs` — individual log entries with optional evidence and approval fields
  - `challengeTeams` — team groupings for team challenges (unique on challengeId+teamName)
  - `challengeTeamMembers` — team membership (unique on challengeTeamId+memberId)
- [ ] Add `export * from './challenges'` to `src/lib/db/schema/index.ts`
- [ ] Run `pnpm db:push` to push schema to Neon
- [ ] Verify with `pnpm typecheck`

**Verify:** All 5 tables exist in Neon, typecheck passes, no import errors.

---

## Phase 2 — Core Server Functions (Admin CRUD + Participation)

**Goal:** Admins can create/update/activate/archive challenges. Members can browse, join, and withdraw.

**File:** `src/lib/workspace-challenges.functions.ts`

**Functions:**
- [ ] `createChallenge` — admin creates challenge in draft status, validates dates/type/goals
- [ ] `updateChallenge` — admin edits draft or active challenge (restricted fields after participants join)
- [ ] `deleteChallenge` (archive) — sets status=archived, awards participation points to active participants, withdraws them
- [ ] `getChallenges` — list challenges for a workspace with participation counts, hide drafts from non-admins
- [ ] `getChallenge` — detail view with participants, teams, caller's participation record
- [ ] `joinChallenge` — member joins active challenge (checks capacity, department eligibility, no duplicates)
- [ ] `withdrawFromChallenge` — member withdraws, recalculates team progress if applicable

**Auth pattern:** Use `getSession()` + `workspaceMembers` lookup, check `workspace_admin` role for admin functions.

**Verify:** Unit tests or manual verification that CRUD flows work, join/withdraw respects constraints.

---

## Phase 3 — Progress Tracking & Completion Logic

**Goal:** Members can log progress. Admins can approve/reject. Completion triggers points + feed post.

**Functions (same file):**
- [ ] `logProgress` — member logs progress value + optional note/evidence
  - Self-report without approval: immediately increments `currentProgress`, caps at `goalTarget`
  - Approval required or admin_verify: inserts log, notifies admins, does NOT increment until approved
  - Habit challenges: enforce max 1 log per participant per calendar day (UTC)
  - Reject logs after challenge `endDate`
  - Check milestones (50%, 75%) for notifications
- [ ] `approveProgressLog` — admin approves, increments progress, checks completion, updates team totals
- [ ] `rejectProgressLog` — admin rejects with optional reason, notifies participant
- [ ] `getMyProgress` — participant's progress, logs, streak stats (habit)
- [ ] `getMyChallenges` — all challenges a member is participating in with progress
- [ ] Completion flow (internal helper):
  - Set participant status=completed, completedAt=now
  - Award `pointsReward` via `pointsTransactions`
  - Create feed nod with `postType='incentive_completion'`
  - Send `challenge_completed` notification

**Points integration:** Use existing `creditWallet` / points transaction pattern from `workspace-points.functions.ts`.

**Verify:** Progress logging increments correctly, approval workflow works, completion awards points and creates feed post.

---

## Phase 4 — Team Challenge Logic

**Goal:** Team formation, aggregated progress, leaderboard, and winner determination.

**Functions (same file):**
- [ ] `createChallengeTeam` — admin creates team (or auto-generates by department)
- [ ] `joinChallengeTeam` — member joins a team (must be challenge participant, one team only)
- [ ] `getTeamProgress` — leaderboard: teams ranked by totalProgress with member details
- [ ] `completeChallenge` — admin finalizes challenge:
  - Complete all participants who met `goalTarget`
  - Award `pointsReward` to completers
  - Determine winning team (highest `totalProgress`, ties broken by earlier avg completion)
  - Award `teamWinnerBonusPoints` to winning team members
  - Award `participationPoints` to non-completers
  - Set remaining active to withdrawn
- [ ] Update `logProgress` / `approveProgressLog` to sync `challengeTeams.totalProgress`

**Verify:** Team progress aggregates correctly, winner determination works, bonus points distributed.

---

## Phase 5 — Challenges List & Detail UI

**Goal:** Members can browse and view challenges. Admins see drafts.

**Routes & Components:**
- [ ] Route: `src/routes/_protected/workspace.$slug/challenges.tsx` — list page
  - Card grid with challenge image/icon, name, type badge, date range, goal summary, participant count
  - Filter tabs: All | Active | Completed | My Challenges (admin also sees Draft)
  - Admin sees "+ Create Challenge" button
- [ ] Route: `src/routes/_protected/workspace.$slug/challenges.$challengeId.tsx` — detail page
  - Hero section: image, name, description, type/status badges
  - Stats row: participants, completions, time remaining
  - Rules section: goal, metric, target, tracking mode, rewards
  - "My Progress" panel (if participating): progress bar, current/target, log button
  - Tabs: Participants | Teams (team challenges) | Activity
  - Join/Withdraw button
- [ ] Add "Challenges" link to workspace sidebar navigation

**Verify:** Pages render correctly, filter tabs work, join/withdraw flows function, navigation works.

---

## Phase 6 — Admin Creation Wizard UI

**Goal:** Multi-step form for admins to create challenges.

**Component:** Challenge creation wizard (modal or page)

**Steps:**
1. **Basics** — Name, description, image upload, challenge type selector
2. **Goal** — Goal description, metric label, target number, tracking mode, approval toggle
3. **Timing** — Start date picker, end date picker (or "Ongoing" toggle)
4. **Rewards** — Points reward, participation points, team bonus (if team), badge selection
5. **Eligibility** — Max participants, department filter (multi-select)
6. **Review** — Summary of all settings, "Save as Draft" or "Activate" buttons

**Verify:** Full wizard flow creates a challenge, validation prevents bad data, draft/activate works.

---

## Phase 7 — Progress Logging, Celebrations & Feed Cards

**Goal:** Members can log progress inline. Completions show celebration + feed card.

**Components:**
- [ ] Progress logging form — inline on detail page / bottom-sheet on mobile
  - Numeric input (locked to 1 for habit), optional note, optional evidence upload
  - "Pending approval" banner when approval required
- [ ] Completion celebration — full-screen confetti (2s), points/badge callout, auto-created feed post
- [ ] Challenge completion feed card — trophy/medal icon, gradient border, member + challenge name, achievement summary, rewards
- [ ] Habit challenge calendar/heatmap — days colored by activity (green=logged, gray=missed)
- [ ] Admin approval UI — pending logs in Activity tab with approve/reject actions

**Verify:** Log progress updates bar, habit enforces 1/day, celebration fires on completion, feed card renders.

---

## Phase 8 — Dashboard Widget, Notifications & Analytics

**Goal:** Dashboard shows active challenges. Notifications fire at key moments. Admin analytics.

**Work:**
- [ ] Dashboard widget: "My Active Challenges" — compact card list (max 3), mini progress bars, link to full list
- [ ] Notification functions (using existing `notifications` table):
  - `challenge_available` — when challenge activated, notify eligible members
  - `challenge_starting_soon` — cron: 24h before startDate
  - `challenge_progress_milestone` — on 50%/75% progress
  - `challenge_ending_soon` — cron: 48h before endDate
  - `challenge_completed` — on completion
  - `challenge_team_standings` — cron: weekly Monday for team challenges
  - `challenge_progress_approved` / `challenge_progress_rejected` — on admin action
  - `challenge_team_won` — on challenge completion for winning team
- [ ] Cron jobs for scheduled notifications (starting_soon, ending_soon, team_standings)
- [ ] Admin analytics page/section:
  - Participation rate, completion rate (overall and by type)
  - Most popular challenges, department engagement
  - Points distributed via challenges
  - Average time to completion, streak stats for habit

**Verify:** Widget shows on dashboard, notifications fire correctly, analytics queries return accurate data.

---

## Notes

- `postType` enum already has `'incentive_completion'` — use this for challenge completion feed posts (spec says `challenge_completion` but we match existing enum)
- `badgeDefinitionId` FK on `challenges` is left as a plain uuid (no FK constraint) until badges schema is finalized
- Points go to `pointsRedeemableBalance` (not allowance) for all challenge rewards
- `automatic` tracking mode is schema-only; UI shows "Coming Soon" and disables selection
- Habit challenges are always individual (never team)
- Late joiners get the full goalTarget (no pro-rating)
- Progress beyond target is accepted for tracking but capped at 100% in the UI
