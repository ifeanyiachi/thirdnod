# Recognize -- Badges & Gamification

Parent: Recognize suite (product 4 of 6)
Depends on: workspace_members, workspaces, nods, points_transactions, workspace_values, nod_value_tags, recognition_votes, nod_reactions

---

## 1. Overview

Badges & Gamification adds achievement badges, leaderboards, streaks, and a levels system to drive consistent recognition culture without making participation feel forced.

**Core principles:**

- Gamification should reward genuine behavior, not game-able metrics
- Leaderboards motivate but can also create pressure -- admin controls visibility
- Automatic badges fire immediately after the triggering action (no cron delay)
- Manual badges let admins spotlight behaviors that algorithms can't detect
- Streaks encourage consistency; levels reward cumulative contribution
- Self-recognition never counts toward badges, streaks, or leaderboards

**Two badge categories:**

1. **Automatic** -- earned by hitting milestones (e.g., "Give 50 recognitions"). Evaluated inline after each relevant action. Every workspace gets a default set seeded on creation.
2. **Manual** -- created and awarded by admins for ad-hoc recognition (e.g., "Q3 Culture Star"). Optionally tied to a spotlight recognition nod.

---

## 2. User Stories

1. **US-01** -- As a member, when I send my first recognition in a workspace, I automatically earn the "First Recognition" badge and see a toast notification.
2. **US-02** -- As a member, when I tag the same company value on 20 recognitions, I automatically earn the "Value Champion" badge for that value.
3. **US-03** -- As a member, when I send at least one recognition every week for 5 consecutive weeks, I earn the "On Fire" streak badge.
4. **US-04** -- As an admin, I can create a custom badge (name, description, emoji/icon, optional bonus points) and manually award it to any member with a personal note.
5. **US-05** -- As an admin, when I award a spotlight recognition, I can attach a badge to the spotlight nod.
6. **US-06** -- As a member, I can view my badge collection on my workspace profile page, showing earned badges with dates and any admin notes.
7. **US-07** -- As a member, I can see the leaderboard on the dashboard sidebar showing the top recognizers for the current period.
8. **US-08** -- As an admin, I can configure leaderboard visibility (all members, managers only, admin only, or off) and the metric being ranked.
9. **US-09** -- As an admin, I can reset the leaderboard manually or configure automatic resets (monthly, quarterly, annually).
10. **US-10** -- As a member, when my cumulative points earned cross a level threshold, I level up (e.g., Newcomer to Contributor) and see a feed post announcement.
11. **US-11** -- As an admin, I can view engagement analytics showing badge earn rates, streak distribution, and level progression.
12. **US-12** -- As a member, I receive an in-app notification (and optional email) when I earn a badge or level up.
13. **US-13** -- As a member, I see a streak flame icon on my posts in the recognition feed when I have an active streak.
14. **US-14** -- As a member who hasn't sent a recognition in 5 days during an active streak, I receive a gentle reminder notification to keep my streak alive.

---

## 3. Database Schema Changes

### New Enums

```typescript
// src/lib/db/schema/enums.ts

export const badgeCategoryEnum = pgEnum('badge_category', [
  'automatic',
  'manual',
])

export const streakTypeEnum = pgEnum('streak_type', [
  'weekly_recognition',
  'daily_recognition',
])

export const leaderboardMetricEnum = pgEnum('leaderboard_metric', [
  'recognition_given',
  'recognition_received',
  'points_given',
  'points_received',
  'badges_earned',
  'longest_streak',
])

export const leaderboardVisibilityEnum = pgEnum('leaderboard_visibility', [
  'all',
  'managers',
  'admins',
  'off',
])

export const leaderboardResetPeriodEnum = pgEnum('leaderboard_reset_period', [
  'weekly',
  'monthly',
  'quarterly',
  'annual',
  'never',
])
```

### New Tables

```typescript
// src/lib/db/schema/badges.ts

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
// Each workspace has its own badge catalog (seeded defaults + admin-created).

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
    triggerRule: jsonb('trigger_rule'),
    // triggerRule shape for automatic badges:
    // {
    //   type: string,        // e.g. "recognition_given_count"
    //   threshold: number,   // e.g. 50
    //   valueId?: string,    // for value_tag_count -- FK to workspace_values
    // }
    bonusPoints: integer('bonus_points').default(0),
    isActive: boolean('is_active').default(true),
    isDefault: boolean('is_default').default(false), // seeded defaults
    displayOrder: integer('display_order').default(0),
    retiredAt: timestamp('retired_at'), // soft-delete; existing awards kept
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
    // null for automatic badges, set for manual awards
    feedPostId: uuid('feed_post_id')
      .references(() => nods.id, { onDelete: 'set null' }),
    // the nod announcing the badge in the feed
    note: text(), // admin's reason for manual award
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [
    unique('uq_member_badge').on(t.memberId, t.badgeDefinitionId),
    // a member can only earn each badge once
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
```

### Schema Barrel Export

Add to `src/lib/db/schema/index.ts`:

```typescript
export * from './badges'
```

### Notification Type Additions

Add to `notificationTypeEnum` values:

```
'badge_earned'
'level_up'
'streak_reminder'
'leaderboard_position'
```

### Points Transaction Type Addition

Add to `pointsTxTypeEnum`:

```
'badge_bonus'
```

---

## 4. Automatic Badge Engine

### Trigger Types

Each automatic badge's `triggerRule` JSONB stores a type and threshold. Supported trigger types:

| `triggerRule.type` | What it measures | Where the count comes from |
|---|---|---|
| `recognition_given_count` | Total recognitions sent | `COUNT(nods)` WHERE `senderId = member.userId AND workspaceId = ws AND status = 'published'` |
| `recognition_received_count` | Total recognitions received | `COUNT(nodRecipients)` joined through nods for the workspace |
| `value_tag_count` | Times a member tagged a specific value | `COUNT(nodValueTags)` WHERE `workspaceValueId = triggerRule.valueId` on nods sent by member |
| `streak_length` | Current consecutive streak length | `streakRecords.currentStreak` for `weekly_recognition` type |
| `points_given_total` | Total points given away (allowance spent) | `SUM(pointsTransactions.points)` WHERE `type = 'given'` and `balanceType = 'allowance'` |
| `points_earned_total` | Total points earned | `workspaceMembers.pointsEarnedLifetime` |
| `unique_recipients` | Distinct people recognized | `COUNT(DISTINCT nodRecipients.userId)` for nods sent by member in the workspace |
| `reactions_received` | Total reactions on member's posts | `COUNT(nodReactions)` on nods where member is a recipient |

### Evaluation Flow

Badge checks run **synchronously after the triggering action** (not via cron). Each action type triggers evaluation of relevant badge types only:

```
Action: recognition published
  -> check: recognition_given_count, unique_recipients, value_tag_count
  -> check: recognition_received_count (for recipients)
  -> update streak for sender
  -> check: streak_length

Action: points transaction created
  -> check: points_given_total, points_earned_total
  -> check level progression

Action: reaction added
  -> check: reactions_received (for post recipients)
```

### Badge Evaluation Function

```typescript
// Pseudocode for the core evaluation logic

async function checkAndAwardBadges(
  workspaceId: string,
  memberId: string,
  triggerTypes: string[], // which trigger types to evaluate
): Promise<AwardedBadge[]> {
  // 1. Get all active automatic badge definitions for this workspace
  //    that match the given trigger types
  const candidateBadges = await db
    .select()
    .from(badgeDefinitions)
    .where(
      and(
        eq(badgeDefinitions.workspaceId, workspaceId),
        eq(badgeDefinitions.category, 'automatic'),
        eq(badgeDefinitions.isActive, true),
        isNull(badgeDefinitions.retiredAt),
      ),
    )

  // 2. Filter to only badges with matching trigger types
  const relevant = candidateBadges.filter(
    (b) => b.triggerRule && triggerTypes.includes(b.triggerRule.type),
  )

  // 3. For each candidate, check if member already has it
  const existingAwards = await db
    .select({ badgeDefinitionId: memberBadges.badgeDefinitionId })
    .from(memberBadges)
    .where(eq(memberBadges.memberId, memberId))

  const existingIds = new Set(existingAwards.map((a) => a.badgeDefinitionId))

  // 4. For each un-earned badge, compute the member's current metric
  //    and compare against the threshold
  const awarded: AwardedBadge[] = []

  for (const badge of relevant) {
    if (existingIds.has(badge.id)) continue

    const currentValue = await computeMetric(
      workspaceId,
      memberId,
      badge.triggerRule,
    )

    if (currentValue >= badge.triggerRule.threshold) {
      // 5. Award the badge (insert into member_badges)
      // 6. Create a feed post (nod) announcing the badge
      // 7. Award bonus points if configured
      // 8. Send notification
      const result = await awardBadgeToMember(memberId, badge)
      awarded.push(result)
    }
  }

  return awarded
}
```

**Idempotency:** The unique constraint `uq_member_badge(memberId, badgeDefinitionId)` prevents double-awarding. If a concurrent request tries to insert a duplicate, the DB rejects it and the function catches the conflict gracefully.

---

## 5. Server Functions

### Badges -- `src/lib/workspace-badges.functions.ts`

```typescript
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

// ── Queries ────────────────────────────────────────────────────────

export const getBadgeDefinitions = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    category: z.enum(['automatic', 'manual']).optional(),
    includeRetired: z.boolean().optional().default(false),
  }))
  .handler(async ({ data }) => {
    // Returns all badge definitions for the workspace.
    // Filters by category if provided. Excludes retired unless includeRetired.
    // Ordered by displayOrder ASC.
  })

export const getMemberBadges = createServerFn({ method: 'GET' })
  .validator(z.object({
    memberId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // Returns all badges earned by a specific member.
    // Joins badgeDefinitions for name/emoji/description.
    // Includes awardedByMemberId (joined to get awarder name) and note.
    // Ordered by earnedAt DESC.
  })

export const getMyBadges = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // Resolves current user's memberId from session, then delegates to
    // getMemberBadges logic.
  })

export const getRecentBadgeAwards = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    limit: z.number().int().min(1).max(50).optional().default(10),
  }))
  .handler(async ({ data }) => {
    // Returns the N most recent badge awards across the workspace.
    // Used for feed integration and activity stream.
    // Joins member name/avatar and badge definition.
  })

// ── Mutations ──────────────────────────────────────────────────────

export const createBadgeDefinition = createServerFn({ method: 'POST' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    name: z.string().min(1).max(100),
    description: z.string().max(500).optional(),
    emoji: z.string().max(10).optional(),
    iconUrl: z.string().url().max(500).optional(),
    category: z.enum(['automatic', 'manual']),
    triggerRule: z.object({
      type: z.enum([
        'recognition_given_count',
        'recognition_received_count',
        'value_tag_count',
        'streak_length',
        'points_given_total',
        'points_earned_total',
        'unique_recipients',
        'reactions_received',
      ]),
      threshold: z.number().int().positive(),
      valueId: z.string().uuid().optional(),
    }).optional(),
    bonusPoints: z.number().int().min(0).optional().default(0),
  }))
  .handler(async ({ data }) => {
    // Auth: require workspace_admin role.
    // Validate: if category=automatic, triggerRule is required.
    // If triggerRule.type=value_tag_count, valueId is required and must
    // exist in workspace_values.
    // Insert into badgeDefinitions.
    // Return the created badge.
  })

export const updateBadgeDefinition = createServerFn({ method: 'POST' })
  .validator(z.object({
    badgeDefinitionId: z.string().uuid(),
    name: z.string().min(1).max(100).optional(),
    description: z.string().max(500).optional(),
    emoji: z.string().max(10).optional(),
    iconUrl: z.string().url().max(500).nullable().optional(),
    triggerRule: z.object({
      type: z.enum([
        'recognition_given_count',
        'recognition_received_count',
        'value_tag_count',
        'streak_length',
        'points_given_total',
        'points_earned_total',
        'unique_recipients',
        'reactions_received',
      ]),
      threshold: z.number().int().positive(),
      valueId: z.string().uuid().optional(),
    }).optional(),
    bonusPoints: z.number().int().min(0).optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().optional(),
  }))
  .handler(async ({ data }) => {
    // Auth: require workspace_admin role.
    // Cannot change category after creation.
    // If changing triggerRule on an automatic badge, do NOT retroactively
    // revoke already-earned awards.
    // Update badge definition.
  })

export const deleteBadgeDefinition = createServerFn({ method: 'POST' })
  .validator(z.object({
    badgeDefinitionId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // Auth: require workspace_admin role.
    // Soft-delete: set retiredAt = now(), isActive = false.
    // Existing member_badges rows are preserved.
    // Badge displays as "Retired" in member profiles.
  })

export const awardBadge = createServerFn({ method: 'POST' })
  .validator(z.object({
    badgeDefinitionId: z.string().uuid(),
    memberId: z.string().uuid(),
    note: z.string().max(500).optional(),
  }))
  .handler(async ({ data }) => {
    // Auth: require workspace_admin or manager role.
    // Validate badge is manual category and active.
    // Validate member belongs to the same workspace.
    // Check if member already has this badge (return early with message).
    // Insert into member_badges with awardedByMemberId = current user's memberId.
    // Create a feed post (nod) announcing the badge award.
    // Award bonus points if badge has bonusPoints > 0.
    // Send badge_earned notification.
    // Return the created award.
  })

export const revokeBadge = createServerFn({ method: 'POST' })
  .validator(z.object({
    memberBadgeId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // Auth: require workspace_admin role.
    // Delete the member_badges row.
    // If a feed post was created, soft-delete it (set deletedAt).
    // If bonus points were awarded, create a 'adjustment' points_transaction
    // to deduct them.
    // Note: automatic badges can be revoked too (e.g., if data was corrected).
  })

// ── Internal (not exported as server functions) ────────────────────

export const checkAndAwardBadges = async (
  workspaceId: string,
  memberId: string,
  triggerTypes: string[],
): Promise<void> => {
  // See Section 4 for full logic.
  // Called internally after recognition publish, points transaction, reaction.
  // Not exposed as a server function -- only called from other server functions.
}
```

### Leaderboard -- `src/lib/workspace-leaderboard.functions.ts`

```typescript
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

export const getLeaderboard = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    metricType: z.enum([
      'recognition_given',
      'recognition_received',
      'points_given',
      'points_received',
      'badges_earned',
      'longest_streak',
    ]).optional().default('recognition_given'),
    period: z.enum(['week', 'month', 'quarter', 'year', 'all_time'])
      .optional().default('month'),
    department: z.string().optional(),
    limit: z.number().int().min(1).max(100).optional().default(10),
  }))
  .handler(async ({ data }) => {
    // Auth: check session, then check leaderboard visibility config.
    // If visibility=off, return empty.
    // If visibility=managers, require manager or admin role.
    // If visibility=admins, require admin role.
    //
    // Query depends on metricType:
    //   recognition_given: COUNT(nods) WHERE senderId = member.userId
    //     AND publishedAt >= periodStart
    //   recognition_received: COUNT(nodRecipients) joined through nods
    //     WHERE publishedAt >= periodStart
    //   points_given: SUM(pointsTransactions.points) WHERE type='given'
    //     AND createdAt >= periodStart
    //   points_received: SUM(pointsTransactions.points) WHERE type IN
    //     ('received', 'vote_received') AND createdAt >= periodStart
    //   badges_earned: COUNT(memberBadges) WHERE earnedAt >= periodStart
    //   longest_streak: MAX(streakRecords.currentStreak)
    //
    // Filter by department if provided.
    // Return: array of { memberId, userId, displayName, avatarUrl,
    //   department, score, rank }.
    // Include current user's rank even if outside top N.
  })

export const getLeaderboardConfig = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // Auth: require session with workspace membership.
    // Return all leaderboard_configs rows for the workspace.
    // If none exist, return defaults (recognition_given, visibility=all,
    // resetPeriod=monthly).
  })

export const updateLeaderboardConfig = createServerFn({ method: 'POST' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    metricType: z.enum([
      'recognition_given',
      'recognition_received',
      'points_given',
      'points_received',
      'badges_earned',
      'longest_streak',
    ]),
    visibility: z.enum(['all', 'managers', 'admins', 'off']).optional(),
    resetPeriod: z.enum(['weekly', 'monthly', 'quarterly', 'annual', 'never']).optional(),
  }))
  .handler(async ({ data }) => {
    // Auth: require workspace_admin role.
    // Upsert the leaderboard_configs row for this workspace + metricType.
  })

export const resetLeaderboard = createServerFn({ method: 'POST' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    metricType: z.enum([
      'recognition_given',
      'recognition_received',
      'points_given',
      'points_received',
      'badges_earned',
      'longest_streak',
    ]).optional(),
  }))
  .handler(async ({ data }) => {
    // Auth: require workspace_admin role.
    // Set lastResetAt = now() on the specified config (or all configs
    // if metricType not provided).
    // Leaderboard queries use lastResetAt as the period start when
    // the period is computed. This effectively zeroes the leaderboard.
    // Note: this does NOT delete any underlying data -- just changes
    // the window the leaderboard query uses.
  })
```

### Streaks -- integrated into `src/lib/workspace-badges.functions.ts`

```typescript
export const getMemberStreak = createServerFn({ method: 'GET' })
  .validator(z.object({
    memberId: z.string().uuid(),
    streakType: z.enum(['weekly_recognition', 'daily_recognition'])
      .optional().default('weekly_recognition'),
  }))
  .handler(async ({ data }) => {
    // Return the streak_records row for this member + type.
    // If none exists, return { currentStreak: 0, longestStreak: 0 }.
  })

export const getStreakLeaderboard = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    streakType: z.enum(['weekly_recognition', 'daily_recognition'])
      .optional().default('weekly_recognition'),
    limit: z.number().int().min(1).max(50).optional().default(10),
  }))
  .handler(async ({ data }) => {
    // Return top N members by currentStreak for the given streak type.
    // Respects leaderboard visibility config (longest_streak metric).
  })

// Internal -- called after a recognition is published
export async function updateStreak(
  memberId: string,
  streakType: 'weekly_recognition' | 'daily_recognition',
): Promise<void> {
  // 1. Get or create streak_records row for this member + type
  // 2. Determine the current period boundary:
  //    - weekly_recognition: ISO week (Monday-Sunday)
  //    - daily_recognition: calendar date
  // 3. If lastActivityDate is in the current period, no-op (already counted)
  // 4. If lastActivityDate is in the immediately preceding period,
  //    increment currentStreak, update lastActivityDate
  // 5. If lastActivityDate is older (gap > 1 period), reset currentStreak=1,
  //    update streakStartDate=today
  // 6. Update longestStreak = max(longestStreak, currentStreak)
  // 7. Trigger checkAndAwardBadges for streak_length trigger type
}
```

### Levels -- integrated into `src/lib/workspace-badges.functions.ts`

```typescript
export const getMemberLevel = createServerFn({ method: 'GET' })
  .validator(z.object({
    memberId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // Return member_levels row with current level info.
    // Also return: pointsToNextLevel (computed from level_definitions),
    // progressPercent.
    // If no member_levels row exists, return level 1 / Newcomer.
  })

export const getLevelDefinitions = createServerFn({ method: 'GET' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
  }))
  .handler(async ({ data }) => {
    // Return all level_definitions for the workspace, ordered by level ASC.
    // If none exist, return the defaults (see Section 8).
  })

export const updateLevelDefinitions = createServerFn({ method: 'POST' })
  .validator(z.object({
    workspaceId: z.string().uuid(),
    levels: z.array(z.object({
      level: z.number().int().min(1).max(20),
      name: z.string().min(1).max(50),
      minPoints: z.number().int().min(0),
      emoji: z.string().max(10).optional(),
    })).min(2).max(20),
  }))
  .handler(async ({ data }) => {
    // Auth: require workspace_admin role.
    // Validate: levels must be contiguous (1, 2, 3, ...).
    // Validate: minPoints must be strictly increasing.
    // Validate: level 1 must start at 0.
    // Replace all level_definitions for this workspace (delete + insert
    // in a transaction).
    // After update: recalculate all member levels in the workspace
    // (batch update member_levels based on their totalPointsEarned
    // against the new thresholds).
  })

// Internal -- called after points are earned
export async function checkLevelProgression(
  workspaceId: string,
  memberId: string,
): Promise<void> {
  // 1. Get member's current totalPointsEarned from member_levels
  //    (or pointsEarnedLifetime from workspace_members as fallback)
  // 2. Get level_definitions for this workspace (or defaults)
  // 3. Determine the correct level for current points
  // 4. If level changed upward:
  //    a. Update member_levels row
  //    b. Create a feed post (nod) announcing the level-up
  //    c. Send level_up notification
}
```

---

## 6. UI/UX Flow

### Badge Showcase (Member Profile)

- Location: workspace member profile page (`workspace.$slug/members/$memberId`)
- Layout: grid of badge cards (3-4 per row on desktop, 2 on mobile)
- Each badge card shows: emoji/icon, badge name, earned date
- Click opens a detail modal

### Badge Detail Modal

- Badge name, emoji/icon (large)
- Description text
- How earned: "Automatic -- Send 50 recognitions" or "Awarded by [Name]"
- Date earned
- Admin note (if manual badge with note)
- If badge definition is retired, show "Retired Badge" label

### Badge Award Announcement (Feed)

- When a badge is earned (automatic or manual), a nod is created with a distinct card style
- Card shows: "[Member] earned the [emoji] [Badge Name] badge!"
- For manual: "Awarded by [Admin Name]" with optional note
- The nod is a system-generated post; senderId is the awarder (manual) or null (automatic)
- Other members can react to badge announcements

### Leaderboard Component

- **Sidebar widget** (dashboard): compact view, top 5, current user highlighted if not in top 5
- **Dedicated page** (`workspace.$slug/leaderboard`): full view with filters
  - Metric selector: dropdown to choose what's being ranked
  - Period selector: This Week / This Month / This Quarter / This Year / All Time
  - Department filter: optional
- Each row: rank number, avatar, name, department, score
- Current user's row is always visible (pinned at bottom if outside top N)
- Empty state: "No recognition activity yet this period. Be the first!"

### Streak Indicator

- Small flame icon next to user's display name in the feed
- Tooltip: "[N]-week streak"
- Only shown for streaks >= 2 weeks
- Color intensity increases with streak length (2-4: orange, 5-9: red, 10+: purple)

### Level Badge

- Shown next to user's name in the feed and profile
- Format: "[Emoji] [Level Name]" (e.g., "Champion")
- Subtle, non-intrusive styling -- small text/chip, not a large badge

### Admin Badge Management

- Location: workspace settings, "Badges" tab
- Table: badge name, emoji, category, trigger/threshold, status, awards count
- Actions per row: edit, retire/activate, view awards
- "Create Badge" button opens a form modal
- Manual badge award: separate "Award Badge" action with member picker and optional note

### Empty State (New Workspace)

- When a workspace is created, seed the default badge set (Section 7)
- Badge management page shows all default badges as "Active"
- Admin can deactivate, edit, or add more badges
- Prompt: "Your workspace comes with 8 starter badges. Customize them or create your own."

---

## 7. Default Badge Set

Every workspace is seeded with these automatic badges on creation. All are `isDefault: true`, `category: 'automatic'`.

| Emoji | Name | Description | `triggerRule` |
|---|---|---|---|
| `"*"` | First Recognition | Send your first recognition | `{ type: "recognition_given_count", threshold: 1 }` |
| `"*"` | On Fire | Maintain a 3-week recognition streak | `{ type: "streak_length", threshold: 3 }` |
| `"*"` | Consistent | Maintain an 8-week recognition streak | `{ type: "streak_length", threshold: 8 }` |
| `"*"` | Top Recognizer | Give 50 recognitions | `{ type: "recognition_given_count", threshold: 50 }` |
| `"*"` | Most Loved | Receive 25 recognitions | `{ type: "recognition_received_count", threshold: 25 }` |
| `"*"` | Value Champion | Tag the same value 20 times | `{ type: "value_tag_count", threshold: 20 }` |
| `"*"` | Connector | Recognize 15 different people | `{ type: "unique_recipients", threshold: 15 }` |
| `"*"` | Crowd Favorite | Receive 100 reactions total | `{ type: "reactions_received", threshold: 100 }` |

Note on "Value Champion": seeded once per workspace without a specific `valueId`. When the workspace defines values, the admin can edit this badge to target a specific value, or create additional value_tag_count badges per value. Alternatively, the engine evaluates value_tag_count across ALL values individually (whichever value first reaches the threshold triggers the badge).

Seed function location: `src/lib/db/seed.ts` (or a dedicated `seedDefaultBadges(workspaceId)` helper called during workspace creation).

---

## 8. Levels System

### Default Level Tiers

Based on `totalPointsEarned` (cumulative lifetime, not current balance):

| Level | Name | Min Points | Emoji |
|---|---|---|---|
| 1 | Newcomer | 0 | `"*"` |
| 2 | Contributor | 100 | `"*"` |
| 3 | Advocate | 500 | `"*"` |
| 4 | Champion | 1500 | `"*"` |
| 5 | Legend | 5000 | `"*"` |

### Behavior

- Levels are workspace-scoped: a member has a different level in each workspace
- `totalPointsEarned` in `member_levels` mirrors `pointsEarnedLifetime` in `workspace_members` (kept in sync during points transactions)
- Level-up triggers:
  1. Update `member_levels` row
  2. Create a feed post: "[Member] leveled up to [Emoji] [Level Name]!"
  3. Send `level_up` notification (in-app + email)
- Level can only go up, never down (even if points are adjusted downward, level is preserved)
- Admin can customize level names, thresholds, and emoji via `updateLevelDefinitions`
- When thresholds change, all members are recalculated in a batch (within a transaction)

---

## 9. Points Integration

### Badge Bonus Points

- Each badge definition has an optional `bonusPoints` field (default: 0)
- When a badge is awarded, if `bonusPoints > 0`:
  - Insert a `pointsTransactions` row with `type = 'badge_bonus'`, `balanceType = 'redeemable'`
  - Increment `workspaceMembers.pointsRedeemableBalance` and `pointsEarnedLifetime`
  - This may trigger a level-up check

### Leaderboard Metrics

The leaderboard can rank members by any of these metrics:

- **recognition_given** -- count of published nods sent
- **recognition_received** -- count of nod_recipients entries received
- **points_given** -- sum of points_transactions where type='given'
- **points_received** -- sum of points_transactions where type in ('received', 'vote_received', 'badge_bonus')
- **badges_earned** -- count of member_badges entries
- **longest_streak** -- current streak from streak_records

All time-bounded metrics use the leaderboard's `lastResetAt` (or computed period start) as the lower bound.

### Streak Bonus Points

- Optional future enhancement: award bonus points for each consecutive week a streak is maintained
- Not in initial implementation -- flagged as a workspace setting for a later phase
- When implemented: `workspaces.streakBonusPointsPerWeek` (integer, default null/0)

---

## 10. Notifications

### Badge Earned

- **Trigger:** `memberBadges` row inserted (automatic or manual)
- **In-app:** notification with badge emoji, name, and "You earned a badge!" message
- **Email:** optional, respects member's email notification preferences
- **Feed:** a system nod is created (see Section 6)
- **Notification type:** `badge_earned`

### Level Up

- **Trigger:** `memberLevels.level` increases
- **In-app:** "You leveled up to [Emoji] [Level Name]!"
- **Email:** optional, includes new level name and points progress
- **Feed:** a system nod is created
- **Notification type:** `level_up`

### Streak Reminder

- **Trigger:** cron job runs daily, finds members with `streakRecords.currentStreak >= 2` AND `lastActivityDate` is 5+ days ago (for weekly_recognition type, meaning they haven't recognized anyone this week and the window is closing)
- **In-app:** "Your [N]-week streak is about to end! Send a recognition to keep it going."
- **Email:** optional
- **Notification type:** `streak_reminder`
- **Frequency cap:** max 1 reminder per streak period (don't nag daily)

### Leaderboard Position Change

- **Trigger:** when a member enters the top 3 or drops out of the top 3 (computed after each relevant action)
- **Admin-configurable:** off by default; can be enabled per workspace
- **In-app:** "You moved to #[N] on the [Metric] leaderboard!"
- **Notification type:** `leaderboard_position`

---

## 11. Edge Cases & Validation

### Badge Definition Deleted (Retired)

- Badge definitions are never hard-deleted; they are soft-deleted via `retiredAt`
- Existing `member_badges` rows referencing a retired badge are preserved
- UI shows the badge with a "Retired" label -- members keep their earned badges
- Retired badges stop being evaluated by the automatic engine

### Member Leaves Workspace

- When a workspace member is removed (status set to inactive or row deleted):
  - `member_badges` rows cascade-delete (FK on workspaceMembers with onDelete: cascade)
  - `streak_records` rows cascade-delete
  - `member_levels` row cascade-deletes
  - Member is excluded from leaderboard queries (filter on active members only)
- If the member rejoins, they start fresh (no badge/streak restoration)

### Admin Downgrades

- If an admin is downgraded to member or manager:
  - They lose access to badge management UI
  - They lose ability to manually award/revoke badges (managers can still award but not create/edit definitions)
  - Their previously awarded badges to others remain intact

### Streak Timezone Handling

- All streak dates use **UTC**
- `lastActivityDate` is stored as a `date` (no time component)
- For weekly streaks, ISO week boundaries (Monday 00:00 UTC to Sunday 23:59 UTC) define the period
- This means members in UTC-negative timezones may see their "week" end slightly earlier in their local time -- acceptable trade-off for simplicity
- If timezone precision becomes important, the `streakRecords` table can be extended with a `timezone` column in a future phase

### Concurrent Badge Evaluations

- The unique constraint `uq_member_badge(memberId, badgeDefinitionId)` prevents double-awarding
- `checkAndAwardBadges` catches unique constraint violations gracefully (ON CONFLICT DO NOTHING semantics)
- Multiple simultaneous recognitions for the same member may both trigger badge checks; only the first insert succeeds, the second is a no-op

### Level Thresholds Changed

- When `updateLevelDefinitions` is called:
  - All `member_levels` rows for the workspace are recalculated in a single transaction
  - Members who now qualify for a higher level are promoted (with feed post + notification)
  - Members whose points fall below their current level's new threshold are NOT demoted (levels only go up)
  - This recalculation is bounded by workspace size (max seats); for very large workspaces, it can be batched

### Self-Recognition

- Nods where the sender is also a recipient do not count toward:
  - `recognition_given_count` badges
  - `recognition_received_count` badges
  - Streak updates
  - Leaderboard metrics
  - `unique_recipients` badges
- This is enforced at the query level in `computeMetric` and `updateStreak`

### Value Champion Without Specific Value

- The default "Value Champion" badge has `triggerRule.type = 'value_tag_count'` with `threshold: 20` but no `valueId`
- When `valueId` is null, the engine checks if ANY single value has been tagged >= threshold times by the member
- Query: `GROUP BY workspaceValueId HAVING COUNT(*) >= threshold`

### Badge Bonus Points with Zero Allowance

- Badge bonus points are added to `redeemable` balance, not `allowance`
- They work regardless of the workspace's `monthlyPointsAllowance` setting
- A member with 0 allowance remaining can still receive badge bonus points

---

## 12. Acceptance Criteria

### Badges -- Core

- [ ] Badge definitions table exists with all specified columns and constraints
- [ ] Member badges table exists with unique constraint on (memberId, badgeDefinitionId)
- [ ] Admin can create a manual badge definition with name, description, emoji, and optional bonus points
- [ ] Admin can create an automatic badge definition with a valid triggerRule
- [ ] Admin can edit, retire, and reactivate badge definitions
- [ ] Admin can manually award a manual badge to any workspace member with an optional note
- [ ] Admin can revoke a badge (removes award, soft-deletes feed post, adjusts bonus points)
- [ ] Manual badge award is rejected if the member already has that badge
- [ ] Badge definitions cannot be hard-deleted; retire (soft-delete) only

### Badges -- Automatic Engine

- [ ] After publishing a recognition, automatic badges are checked for the sender
- [ ] After receiving a recognition, automatic badges are checked for each recipient
- [ ] After a reaction is added, `reactions_received` badges are checked for post recipients
- [ ] Each trigger type (`recognition_given_count`, `recognition_received_count`, `value_tag_count`, `streak_length`, `points_given_total`, `points_earned_total`, `unique_recipients`, `reactions_received`) evaluates correctly
- [ ] Automatic badge evaluation is idempotent (no double-awarding on concurrent calls)
- [ ] Self-recognition does not count toward any badge metric
- [ ] `value_tag_count` with null `valueId` checks all values individually
- [ ] Badge with `bonusPoints > 0` correctly credits redeemable balance and logs a points_transaction

### Badges -- Default Set

- [ ] New workspace creation seeds 8 default badge definitions
- [ ] Default badges are marked `isDefault: true`
- [ ] Admin can deactivate or edit default badges

### Badges -- UI

- [ ] Member profile page shows a grid of earned badges with emoji, name, and date
- [ ] Clicking a badge opens a detail modal with description, how earned, and admin note
- [ ] Retired badges display with a "Retired" label on member profiles
- [ ] Feed shows badge award announcements as distinct card types
- [ ] Admin settings page has a Badges tab with CRUD table
- [ ] Admin can award a badge from the badge management page (member picker + note)

### Leaderboard

- [ ] Leaderboard page renders top N members with rank, avatar, name, department, score
- [ ] Leaderboard sidebar widget shows top 5 on the dashboard
- [ ] Leaderboard supports all 6 metric types
- [ ] Leaderboard supports period filtering (week, month, quarter, year, all time)
- [ ] Leaderboard supports department filtering
- [ ] Current user's rank is always shown (pinned at bottom if outside top N)
- [ ] Admin can configure leaderboard visibility (all, managers, admins, off)
- [ ] Leaderboard is hidden for users who don't meet the visibility requirement
- [ ] Admin can configure reset period (weekly, monthly, quarterly, annual, never)
- [ ] Admin can manually reset the leaderboard
- [ ] Leaderboard excludes inactive/removed members
- [ ] Empty state shown when no data exists for the selected period

### Streaks

- [ ] Streak record is created/updated when a member publishes a recognition
- [ ] Weekly streak increments when activity spans consecutive ISO weeks
- [ ] Streak resets to 1 when a week is skipped
- [ ] `longestStreak` is updated when `currentStreak` exceeds it
- [ ] Streak indicator (flame icon) appears on feed posts for members with streak >= 2
- [ ] Streak tooltip shows the current streak count
- [ ] Streak reminder notification fires when a member with an active streak has not recognized anyone in 5+ days
- [ ] Streak reminder is capped at 1 per streak period
- [ ] Self-recognition does not extend a streak

### Levels

- [ ] Default level definitions (5 tiers) are used when none are configured
- [ ] `member_levels` row is created for new workspace members at Level 1
- [ ] Level-up triggers when `pointsEarnedLifetime` crosses a threshold
- [ ] Level-up creates a feed post and sends a notification
- [ ] Levels only go up, never down
- [ ] Admin can customize level names, thresholds, and emoji
- [ ] Changing thresholds recalculates all member levels in a transaction
- [ ] Level badge (emoji + name) is displayed next to member name in the feed

### Notifications

- [ ] `badge_earned` notification is sent when a badge is awarded (automatic or manual)
- [ ] `level_up` notification is sent when a member levels up
- [ ] `streak_reminder` notification is sent via daily cron when streak is at risk
- [ ] `leaderboard_position` notification is optional and admin-configurable
- [ ] All notifications respect member's notification preferences
- [ ] Email notifications are optional and respect email opt-in settings

### Edge Cases

- [ ] Retired badge definitions preserve existing member awards
- [ ] Member removal cascades badge, streak, and level data
- [ ] Downgraded admin loses badge management access
- [ ] Concurrent badge evaluations do not produce duplicate awards
- [ ] Level threshold changes do not demote members
