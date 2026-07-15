# Badges & Gamification — Phased Implementation Plan

Source spec: `knowledge/recognize/04-badges-gamification.md`

---

## Current State

- **No badge/gamification schema exists** — no tables, no enums, no server functions
- **Partial enum values exist** — `badge_earned` and `level_up` already in `postTypeEnum`; `pointsTxTypeEnum` does NOT have `badge_bonus` yet
- **Basic leaderboard exists** — `getWorkspaceLeaderboard` in `workspace-nods.functions.ts` ranks by sent/received with time filter; the route is at `workspace.$slug/leaderboard.tsx`; a sidebar widget in `feed-sidebar.tsx` shows top 5
- **Points service exists** — `awardPoints()` in `src/lib/services/points.ts` handles balance updates + `pointsEarnedLifetime`; does not yet accept `badge_bonus` type
- **Notifications table exists** — `notifications` table with `notificationTypeEnum`; missing `badge_earned`, `level_up`, `streak_reminder`, `leaderboard_position` values

---

## Phase 1 — Schema & Enums

**Goal:** All database tables and enum types exist; schema barrel-exports updated; default badges seed function ready.

### Tasks

1. **Add new enums** to `src/lib/db/schema/enums.ts`:
   - `badgeCategoryEnum` — `automatic`, `manual`
   - `streakTypeEnum` — `weekly_recognition`, `daily_recognition`
   - `leaderboardMetricEnum` — `recognition_given`, `recognition_received`, `points_given`, `points_received`, `badges_earned`, `longest_streak`
   - `leaderboardVisibilityEnum` — `all`, `managers`, `admins`, `off`
   - `leaderboardResetPeriodEnum` — `weekly`, `monthly`, `quarterly`, `annual`, `never`

2. **Add enum values** to existing enums:
   - `notificationTypeEnum` — add `badge_earned`, `level_up`, `streak_reminder`, `leaderboard_position`
   - `pointsTxTypeEnum` — add `badge_bonus`

3. **Create `src/lib/db/schema/badges.ts`** with all 6 tables:
   - `badgeDefinitions` — workspace badge catalog
   - `memberBadges` — awarded badges (unique per member+badge)
   - `streakRecords` — per-member streak tracking
   - `memberLevels` — per-member level state
   - `levelDefinitions` — workspace-configurable level thresholds
   - `leaderboardConfigs` — per-workspace leaderboard settings

4. **Update barrel export** — add `export * from './badges'` to `src/lib/db/schema/index.ts`

5. **Create seed helper** — `seedDefaultBadges(workspaceId)` in `src/lib/db/seed.ts` (or a standalone helper) that inserts the 8 default automatic badges and 5 default level definitions

6. **Generate migration** — `pnpm db:generate` and verify with `pnpm db:push`

### Verification

- `pnpm typecheck` passes
- Tables exist in Neon (via `db:push` or `db:migrate`)
- Seed function creates 8 badges + 5 levels for a test workspace

### Files touched

- `src/lib/db/schema/enums.ts` (modify)
- `src/lib/db/schema/badges.ts` (new)
- `src/lib/db/schema/index.ts` (modify)
- `src/lib/db/seed.ts` (modify)
- `drizzle/` (generated migration)

---

## Phase 2 — Server Functions (Core Logic)

**Goal:** All badge CRUD, automatic badge engine, streak tracking, level progression, and leaderboard queries are functional and tested.

Depends on: Phase 1 complete

### Tasks

1. **Create `src/lib/workspace-badges.functions.ts`** — Badge server functions:
   - `getBadgeDefinitions` — list badges for a workspace (filterable by category)
   - `getMemberBadges` — list badges earned by a member (joins definition data)
   - `getMyBadges` — current user's badges (resolves memberId from session)
   - `getRecentBadgeAwards` — recent awards across workspace (for feed)
   - `createBadgeDefinition` — admin creates badge (validates triggerRule for automatic)
   - `updateBadgeDefinition` — admin edits badge (cannot change category)
   - `deleteBadgeDefinition` — soft-delete via `retiredAt`
   - `awardBadge` — admin manually awards a manual badge to a member
   - `revokeBadge` — admin removes an award (adjusts bonus points if any)

2. **Implement automatic badge engine** (internal, not server fn):
   - `checkAndAwardBadges(workspaceId, memberId, triggerTypes)` — evaluates all matching automatic badges
   - `computeMetric(workspaceId, memberId, triggerRule)` — computes the current count/value for each trigger type
   - Self-recognition exclusion at the query level
   - `value_tag_count` with null `valueId` checks all values individually
   - Idempotent via `ON CONFLICT DO NOTHING` on the unique constraint

3. **Implement streak logic** (internal + server fns):
   - `updateStreak(memberId, streakType)` — called after recognition publish
   - `getMemberStreak` — query current streak for a member
   - `getStreakLeaderboard` — top N by current streak
   - ISO week boundaries for `weekly_recognition`
   - Self-recognition does not extend streaks

4. **Implement level system** (internal + server fns):
   - `checkLevelProgression(workspaceId, memberId)` — called after points earned
   - `getMemberLevel` — current level + progress to next
   - `getLevelDefinitions` — workspace levels (or defaults)
   - `updateLevelDefinitions` — admin customizes thresholds (batch recalculates all members)
   - Levels only go up, never down

5. **Create `src/lib/workspace-leaderboard.functions.ts`** — Leaderboard server functions:
   - `getLeaderboard` — multi-metric, period-filtered, department-filtered, visibility-gated
   - `getLeaderboardConfig` — read config (with defaults fallback)
   - `updateLeaderboardConfig` — admin sets visibility + reset period
   - `resetLeaderboard` — admin manual reset (sets `lastResetAt`)
   - Replaces or wraps the existing `getWorkspaceLeaderboard` in `workspace-nods.functions.ts`

6. **Update `awardPoints`** in `src/lib/services/points.ts`:
   - Accept `badge_bonus` as a valid type
   - After awarding redeemable points, call `checkLevelProgression`

7. **Hook badge checks into existing flows**:
   - After nod publish in `saveWorkspaceNod` → call `checkAndAwardBadges` for sender (recognition_given_count, unique_recipients, value_tag_count) and each recipient (recognition_received_count)
   - After `updateStreak` → call `checkAndAwardBadges` for streak_length
   - After reaction added → call `checkAndAwardBadges` for reactions_received

### Verification

- Unit tests for `computeMetric` covering all 8 trigger types
- Unit tests for `updateStreak` (increment, reset, no-op within same period)
- Unit tests for `checkLevelProgression` (level-up, no change, never-down)
- Manual test: publish a recognition → verify sender streak updates, badges check runs
- `pnpm typecheck` passes

### Files touched

- `src/lib/workspace-badges.functions.ts` (new)
- `src/lib/workspace-leaderboard.functions.ts` (new)
- `src/lib/services/points.ts` (modify — accept `badge_bonus`, call level check)
- `src/lib/workspace-nods.functions.ts` (modify — hook badge checks after publish)
- Potentially `src/lib/workspace-feed.functions.ts` (if reactions trigger badge checks)

---

## Phase 3 — UI

**Goal:** All user-facing and admin-facing interfaces for badges, streaks, levels, and leaderboard are functional.

Depends on: Phase 2 complete

### Tasks

1. **Admin Badge Management** — workspace settings, "Badges" tab:
   - Badge definitions table (name, emoji, category, trigger, status, award count)
   - Create badge modal (manual or automatic, with trigger rule builder for automatic)
   - Edit/retire/reactivate actions
   - Award badge action (member picker + optional note) for manual badges
   - Revoke badge action
   - Location: `src/components/workspace/settings/badges-section.tsx`
   - Wire into workspace settings tabs in `src/components/workspace/settings/`

2. **Admin Level Management** — workspace settings, "Levels" sub-section:
   - Table of level tiers (level #, name, min points, emoji)
   - Edit all thresholds in a form, save as batch
   - Location: within badges settings section or own sub-tab

3. **Admin Leaderboard Config** — workspace settings:
   - Visibility toggle (all/managers/admins/off)
   - Reset period selector
   - Manual reset button
   - Could live in existing features section or a dedicated sub-section

4. **Member Profile Badge Showcase**:
   - Grid of earned badges (3-4 per row desktop, 2 mobile)
   - Each card: emoji, badge name, earned date
   - Badge detail modal: description, how earned, admin note, retired label
   - Location: `workspace.$slug/members/$memberId` route (or profile section)

5. **Leaderboard Page Upgrade** — `workspace.$slug/leaderboard.tsx`:
   - Metric selector dropdown (all 6 metrics)
   - Period selector (week/month/quarter/year/all time)
   - Department filter (optional)
   - Current user's rank pinned at bottom if outside top N
   - Visibility gating (hide if user doesn't meet visibility config)

6. **Leaderboard Sidebar Widget** — `feed-sidebar.tsx`:
   - Already shows top 5; upgrade to use new `getLeaderboard` function
   - Highlight current user if in list

7. **Feed Integration**:
   - Badge earned card style in feed (`feed-card-badge.tsx` or inline in `feed-card.tsx`)
   - Level-up card style in feed
   - Streak flame icon next to display name on feed posts (streak >= 2)
   - Streak tooltip with count
   - Level badge chip next to display name

8. **My Badges Page** (optional):
   - Personal badge collection accessible from user profile or workspace sidebar
   - Uses `getMyBadges` server function

### Verification

- Admin can create, edit, retire, and award badges through the UI
- Member can see earned badges on their profile
- Leaderboard renders with all metric/period/department filters
- Feed shows badge earned and level-up announcements with correct card styling
- Streak flame appears on feed posts for members with active streaks
- All views responsive (mobile + desktop)
- Visibility gating works (leaderboard hidden when config says off)

### Files touched

- `src/components/workspace/settings/badges-section.tsx` (new)
- `src/components/workspace/settings/index.ts` (modify — add badges tab)
- `src/components/workspace/settings/types.ts` (modify — add tab type if needed)
- `src/routes/_protected/workspace.$slug/leaderboard.tsx` (modify)
- `src/components/workspace/feed/feed-sidebar.tsx` (modify)
- `src/components/workspace/feed/feed-card.tsx` (modify — badge/level/streak rendering)
- `src/routes/_protected/workspace.$slug/members.$memberId.tsx` (modify — badge showcase)
- Various component files for modals/cards

---

## Phase 4 — Notifications & Streak Cron

**Goal:** All notification types fire correctly; streak reminder cron runs daily.

Depends on: Phase 2 complete (can run in parallel with Phase 3)

### Tasks

1. **Add notification type values** (if not done in Phase 1 migration):
   - `badge_earned`, `level_up`, `streak_reminder`, `leaderboard_position`

2. **Fire notifications from server functions**:
   - `badge_earned` — when `memberBadges` row inserted (automatic or manual award)
   - `level_up` — when `memberLevels.level` increases
   - `leaderboard_position` — when member enters/leaves top 3 (optional, admin-configurable)
   - All respect member notification preferences

3. **Email notifications** (optional, respects email opt-in):
   - Badge earned email
   - Level-up email (include new level name + progress)

4. **Streak reminder cron**:
   - Daily cron job (Vercel cron or Nitro scheduled task)
   - Finds members with `currentStreak >= 2` and `lastActivityDate` 5+ days ago
   - Sends `streak_reminder` notification (in-app + optional email)
   - Frequency cap: max 1 reminder per streak period
   - Location: `src/routes/api/cron/streak-reminder.ts` or equivalent

5. **Streak expiry logic** (optional — can also be lazy-evaluated):
   - Could run in same cron: find streaks where `lastActivityDate` is > 1 full period ago and reset `currentStreak = 0`
   - Or evaluate lazily on next action (already handled in `updateStreak`)

### Verification

- Badge earned → notification appears in notification tray
- Level-up → notification appears
- Streak reminder fires for test member with stale streak
- Streak reminder doesn't fire more than once per period
- Email sent when member has email notifications enabled
- `pnpm typecheck` passes

### Files touched

- `src/lib/workspace-badges.functions.ts` (modify — add notification calls)
- `src/lib/services/email-dispatch.ts` (modify — add badge/level email templates)
- `src/routes/api/cron/streak-reminder.ts` (new)
- Notification preference logic (if not already generic)

---

## Dependencies & Ordering

```
Phase 1 (Schema)
  └──> Phase 2 (Server Functions)
         ├──> Phase 3 (UI)
         └──> Phase 4 (Notifications & Cron)  ← can run parallel with Phase 3
```

---

## Key Decisions & Notes

1. **Existing leaderboard** — The current `getWorkspaceLeaderboard` in `workspace-nods.functions.ts` supports `sent`/`received` metrics with `all`/`week`/`month` time filters. Phase 2 introduces a more capable replacement in `workspace-leaderboard.functions.ts`. The old function should be deprecated and callers migrated.

2. **Badge bonus points** — Use the existing `awardPoints` service with a new `badge_bonus` type. Points go to `redeemable` balance (not allowance).

3. **Self-recognition exclusion** — Already enforced in `saveWorkspaceNod` (throws if `recipientUserId === session.user.id`). Badge metric queries must also exclude self-recognition at the SQL level for robustness.

4. **Seed on workspace creation** — `seedDefaultBadges` must be called during workspace creation flow, not just from the standalone seed script. Locate the workspace creation handler and add the call there.

5. **Feed post types** — `badge_earned` and `level_up` already exist in `postTypeEnum`. No enum migration needed for feed cards, only for notification types and points tx type.

6. **Admin panel separation** — Badge CRUD server functions live in this repo since they're called by workspace admins within the app (not the separate admin panel). The admin panel repo only handles platform-level admin.
