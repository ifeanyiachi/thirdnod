# Nominations & Awards — Implementation Plan

Source spec: `knowledge/recognize/05-nominations-awards.md`

## Phase 1 — Schema & Enums

- Add new enums to `src/lib/db/schema/enums.ts`:
  - `awardProgramStatusEnum` (draft, active, paused, archived)
  - `awardCycleStatusEnum` (nominations_open, voting_open, judging, completed)
  - `awardSelectionModeEnum` (judge_panel, open_vote)
  - `awardRecurrenceEnum` (one_time, monthly, quarterly, annual)
  - `nominationStatusEnum` (pending, shortlisted, winner, rejected)
- Add new notification types to `notificationTypeEnum`: nominations_open, nomination_received, voting_open, vote_reminder, award_winner, award_winner_announced, judge_assigned
- Add new points tx types to `pointsTxTypeEnum`: award_winner, award_nominee
- Create `src/lib/db/schema/awards.ts` with tables: award_programs, award_program_cycles, award_program_judges, award_nominations, award_nomination_votes
- Export from `src/lib/db/schema/index.ts`
- Run `pnpm db:push` to sync schema

**Checkpoint:** All tables exist in Neon, typecheck passes.

---

## Phase 2 — Server Functions (Core)

File: `src/lib/workspace-awards.functions.ts`

- Program management (admin): createAwardProgram, updateAwardProgram, deleteAwardProgram (archive), getAwardPrograms, getAwardProgram, activateProgram, pauseProgram
- Cycle management (admin): startNewCycle, extendNominationDeadline, transitionCycleToVoting, transitionCycleToJudging, closeCycle
- Nominations: submitNomination, withdrawNomination, getNominations, getMyNominations
- Voting: castVote, removeVote, getVoteCounts
- Judging: addJudge, removeJudge, shortlistNomination, selectWinner
- Winner announcement: announceWinner (creates feed post, awards points, sends notifications)
- Hall of Fame: getHallOfFame
- Analytics: getAwardProgramAnalytics

**Checkpoint:** All server functions implemented with auth checks, validation, and points integration. Unit tests for critical paths (nomination limits, eligibility, tie detection).

---

## Phase 3 — UI (Awards List + Program Detail + Nominations)

- Add "Awards" nav item (trophy icon) to workspace sidebar
- Awards list page: `src/routes/_protected/workspace.$slug/awards.tsx`
  - Tab filters (Active, Completed, Draft, Archived)
  - Program cards with cycle status, nomination count, action buttons
  - "Create Program" button (admin only)
- Program detail page: `src/routes/_protected/workspace.$slug/awards.$programId.tsx`
  - Program header, current cycle section with status timeline
  - Nominee cards with reasons
  - "Nominate Someone" button
  - Admin panel (transition buttons, settings)
- Nomination form modal (nominee selector, reason textarea, remaining count)
- Create Program form (admin): name, description, emoji, selection mode, recurrence, eligibility, points config

**Checkpoint:** Admin can create programs, members can browse and nominate. UI tested in browser.

---

## Phase 4 — UI (Voting, Judging, Winner, Hall of Fame)

- Voting interface on program detail (vote buttons, countdown, hidden counts for members)
- Judge panel view (shortlist toggles, select winner button for admin)
- Winner announcement flow (admin triggers, confirmation modal with optional custom message)
- Winner feed card (postType `nomination_winner`): celebration styling, trophy icon, winner details, points/badge display
- Hall of Fame page: `src/routes/_protected/workspace.$slug/awards.hall-of-fame.tsx`
  - Timeline/grid view toggle
  - Filter by program and time period
  - Winner cards with program info, avatar, reason
- My Nominations section (given/received history)

**Checkpoint:** Full voting and judging flows work end-to-end. Winner announcement creates feed post. Hall of Fame displays past winners.

---

## Phase 5 — Cron Job, Notifications & Edge Cases

- Cron job for auto-transitions:
  - Nomination deadline passed → transition to voting_open or judging
  - Voting deadline passed → auto-complete (or notify admin on tie)
  - Vote reminder 24h before deadline
- Notification dispatch for all 7 notification types
- Edge case handling:
  - Zero nominations (cycle stays open, admin notified)
  - Vote tie (admin breaks tie)
  - Inactive nominee handling
  - Program archived during active cycle (force-close)
  - Judge/nominee conflict prevention
- Final integration testing

**Checkpoint:** Automated lifecycle works. All edge cases handled. Feature complete.
