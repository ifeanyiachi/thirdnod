# 03 - Milestones & Celebrations

> Product 3 of 6 in the Recognize suite.
> Status: Spec (not yet implemented beyond base schema).
> Last updated: 2026-07-13

---

## 1. Overview

Milestones & Celebrations automates recognition for birthdays, work anniversaries, and configurable custom milestones so that no occasion in the workspace goes unnoticed.

### Core Idea

The system detects upcoming milestones from member profile data (`dateOfBirth`, `employmentStartDate`, and custom trigger rules), then acts according to the workspace's configured **celebration mode**:

| Mode | Behavior |
|------|----------|
| `auto_post` | System creates a feed post (nod) automatically. Team can pile on with messages, reactions, and GIFs. |
| `notify_manager` | The member's manager receives a notification nudging them to create a spotlight or recognition nod. No automatic post. |
| `notify_team` | All workspace members receive a notification to recognize the person. No automatic post. |

### Feed Appearance

Milestone posts are visually distinct in the unified social feed:

- **Birthday posts**: cake icon, warm confetti border, expandable "birthday card" section showing team pile-on messages.
- **Anniversary posts**: years-of-service badge (e.g., "5 YEARS"), trophy icon, confetti accent.
- **Custom milestones**: admin-chosen icon and color, same card layout.

All milestone posts share the feed alongside peer recognitions, spotlights, and other nod types. They support the same reactions and comments as regular nods, plus the milestone-specific pile-on messages (see Section 7).

### What Already Exists

The following infrastructure is already built:

- `workspace_members.dateOfBirth` (date) and `workspace_members.employmentStartDate` (date) columns.
- `workspaces.autoCelebrateBirthdays` (boolean), `workspaces.autoCelebrateAnniversaries` (boolean), `workspaces.celebrationMode` (varchar, default `'notify'`).
- `milestone_events` table with unique constraint on `(workspaceId, memberId, type, eventDate)`.
- `milestone_type` enum: `birthday`, `work_anniversary`.
- `milestone_event_status` enum: `pending`, `auto_posted`, `notified`, `completed`, `skipped`.
- A daily cron route at `src/routes/api/cron/milestones.ts` that processes same-day milestones (no advance window).
- `notification_type` enum includes `milestone_upcoming`.

### What This Spec Adds

- Per-milestone-type configuration (celebration mode, advance notice, points, templates).
- Custom milestone types defined by workspace admins.
- Pile-on mechanics (team messages collected before or after the milestone post).
- Points integration with workspace budget.
- Privacy controls and opt-out.
- Advance notice window and upcoming-milestone dashboard widget.
- Bulk import of milestone dates via CSV.

---

## 2. User Stories

### US-01: Auto-detected birthday celebration
As the **system**, when a workspace has `autoCelebrateBirthdays` enabled and celebration mode is `auto_post`, I detect a member's upcoming birthday and create a celebration post in the feed on their birthday, so no one has to remember manually.

### US-02: Team pile-on for birthday
As a **workspace member**, I can add a personal message (text or GIF) to an upcoming birthday card before the birthday arrives, so the celebrant receives a collective digital card on their special day.

### US-03: Work anniversary with years badge
As the **system**, I celebrate a member's work anniversary by creating a feed post that prominently displays their years of service (e.g., "3 YEARS"), so the whole team can appreciate their tenure.

### US-04: Admin configures milestones
As a **workspace admin**, I can toggle which milestone types are celebrated, set the celebration mode per type, configure advance notice days, and set auto-awarded points, so celebrations match our company culture.

### US-05: Admin creates custom milestone
As a **workspace admin**, I can define custom milestone types (e.g., "First 90 Days", "5-Year Club", "Promotion") with a trigger rule, icon, and description, so we celebrate moments unique to our organization.

### US-06: Member sets birthday
As a **workspace member**, I can set my date of birth in my workspace profile. Only the month and day are visible to other members; the full date is visible to admins only.

### US-07: Admin bulk-imports dates
As a **workspace admin**, I can upload a CSV with member emails, dates of birth, and employment start dates to populate milestone data in bulk, so I don't have to enter them one by one.

### US-08: Manager gets anniversary nudge
As a **manager**, when celebration mode is `notify_manager`, I receive a notification N days before a direct report's work anniversary prompting me to send them a recognition nod.

### US-09: Admin skips a milestone
As a **workspace admin**, I can skip a specific pending milestone event for a member (e.g., the member is on leave), changing its status to `skipped` without sending any notification or post.

### US-10: Member opts out of birthday
As a **workspace member**, I can opt out of birthday celebrations in my workspace profile settings. When opted out, the system skips my birthday milestone entirely.

### US-11: Upcoming milestones dashboard widget
As a **workspace member**, I can see an "Upcoming Milestones" widget on the workspace dashboard showing birthdays and anniversaries in the next 14 days.

### US-12: Manually trigger celebration
As a **workspace admin**, I can manually trigger a milestone celebration (useful for testing or for the `notify_manager`/`notify_team` modes where the admin wants to force-post).

---

## 3. Database Schema Changes

### 3.1 Enum Additions

Extend `milestone_type` to support custom types. Since Postgres enums are not easily extensible at runtime, custom milestone types will use a separate lookup table (Section 3.4) with a discriminated approach: the `milestone_events.type` column keeps the enum for built-in types (`birthday`, `work_anniversary`), and a new nullable `customMilestoneTypeId` FK is added for custom types.

Add a new enum value to `milestone_event_status`:

```typescript
// src/lib/db/schema/enums.ts — no changes needed to milestoneTypeEnum
// milestoneTypeEnum already covers: 'birthday', 'work_anniversary'

// milestoneEventStatusEnum already covers: 'pending', 'auto_posted', 'notified', 'completed', 'skipped'
// No new values required.
```

Add new notification type values:

```typescript
// Extend notificationTypeEnum — add these values:
//   'milestone_pile_on_reminder'   — reminder to contribute to a pile-on before deadline
//   'milestone_manager_nudge'      — nudge to a manager to recognize a direct report
//   'milestone_team_nudge'         — nudge to all members (notify_team mode)
```

### 3.2 New Table: `workspace_milestone_configs`

Per-workspace, per-milestone-type configuration. One row per milestone type per workspace.

```typescript
// src/lib/db/schema/teams.ts

export const workspaceMilestoneConfigs = pgTable(
  'workspace_milestone_configs',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    // For built-in types, matches milestoneTypeEnum. For custom, set to null.
    milestoneType: milestoneTypeEnum('milestone_type'),
    // For custom types, references custom_milestone_types. For built-in, null.
    customMilestoneTypeId: uuid('custom_milestone_type_id')
      .references(() => customMilestoneTypes.id, { onDelete: 'cascade' }),
    enabled: boolean().default(true).notNull(),
    celebrationMode: varchar('celebration_mode', { length: 20 })
      .default('auto_post')
      .notNull(), // 'auto_post' | 'notify_manager' | 'notify_team'
    advanceNoticeDays: integer('advance_notice_days').default(3).notNull(),
    pileOnEnabled: boolean('pile_on_enabled').default(true).notNull(),
    pileOnDeadlineDays: integer('pile_on_deadline_days').default(1).notNull(),
    // Number of days before the event to open the pile-on card.
    // 0 = pile-on opens on the day of the event (post-event comments only).
    autoPostTemplate: text('auto_post_template'),
    // Template string with placeholders: {{memberName}}, {{years}}, {{milestoneName}}
    // null = use system default template.
    pointsToAward: integer('points_to_award').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    // Each workspace can only have one config per built-in type:
    unique('uq_milestone_config_builtin').on(t.workspaceId, t.milestoneType),
    // Each workspace can only have one config per custom type:
    unique('uq_milestone_config_custom').on(t.workspaceId, t.customMilestoneTypeId),
    index('idx_milestone_configs_workspace').on(t.workspaceId),
  ],
)
```

**Check constraint** (applied in migration SQL): exactly one of `milestone_type` or `custom_milestone_type_id` must be non-null.

### 3.3 New Table: `milestone_messages`

Team pile-on messages attached to a milestone event, forming a digital group card.

```typescript
// src/lib/db/schema/teams.ts

export const milestoneMessages = pgTable(
  'milestone_messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    milestoneEventId: uuid('milestone_event_id')
      .notNull()
      .references(() => milestoneEvents.id, { onDelete: 'cascade' }),
    authorMemberId: uuid('author_member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    messageBody: text('message_body').notNull(),
    // Supports plain text, or HTML with inline GIF/image references.
    gifUrl: varchar('gif_url', { length: 500 }),
    // Optional GIF attachment (Giphy/Tenor URL).
    displayOrder: integer('display_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    // One message per member per milestone event:
    unique('uq_milestone_message_author').on(t.milestoneEventId, t.authorMemberId),
    index('idx_milestone_messages_event').on(t.milestoneEventId),
  ],
)
```

### 3.4 New Table: `custom_milestone_types`

Admin-defined milestone types with trigger rules.

```typescript
// src/lib/db/schema/teams.ts

export const customMilestoneTypes = pgTable(
  'custom_milestone_types',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 100 }).notNull(),
    description: text(),
    icon: varchar({ length: 10 }), // Emoji icon
    color: varchar({ length: 7 }), // Hex color for card accent
    triggerType: varchar('trigger_type', { length: 30 }).notNull(),
    // 'days_after_employment_start' — fires X days after employmentStartDate
    // 'annual_employment_date'      — fires every year on employmentStartDate (like anniversary but custom label)
    // 'manual'                      — admin triggers manually per member
    triggerDays: integer('trigger_days'),
    // For 'days_after_employment_start': number of days (e.g., 90 for "First 90 Days").
    // For 'annual_employment_date': the specific year to fire (e.g., 5 for "5-Year Club"), null = every year.
    // For 'manual': null (not used).
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_custom_milestone_name').on(t.workspaceId, t.name),
    index('idx_custom_milestone_workspace').on(t.workspaceId),
  ],
)
```

### 3.5 Additions to `milestone_events`

Add columns for custom milestone support and pile-on tracking:

```typescript
// New columns on milestone_events:
customMilestoneTypeId: uuid('custom_milestone_type_id')
  .references(() => customMilestoneTypes.id, { onDelete: 'set null' }),
  // Set when this event is for a custom milestone type.
pileOnOpensAt: timestamp('pile_on_opens_at'),
  // When the pile-on card becomes visible to team members.
  // Null if pile-on is disabled for this milestone type.
pileOnClosesAt: timestamp('pile_on_closes_at'),
  // Deadline for pile-on contributions. After this, the card is sealed.
  // Null if pile-on is disabled.
pointsAwarded: integer('points_awarded').default(0),
  // Points actually awarded for this event (recorded after awarding).
```

### 3.6 Addition to `workspace_members`

Add opt-out flag for birthday celebrations:

```typescript
// New column on workspace_members:
birthdayOptOut: boolean('birthday_opt_out').default(false),
```

### 3.7 Addition to `nods`

Per the design decision in doc 01, the `nods` table will receive a `postType` column. This column does not exist yet and must be added:

```typescript
// New column on nods:
postType: varchar('post_type', { length: 30 }).default('peer_recognition'),
// Values: 'peer_recognition', 'spotlight', 'milestone', 'nomination_winner', 'incentive_completion'
```

When the milestone cron creates a nod, it sets `postType = 'milestone'`. The feed query filters or styles posts based on this column.

### 3.8 Schema Barrel Export

Add new tables to `src/lib/db/schema/index.ts`:

```typescript
export {
  // ... existing teams.ts exports ...
  workspaceMilestoneConfigs,
  milestoneMessages,
  customMilestoneTypes,
} from './teams'
```

---

## 4. Cron Job / Scheduled Task

### 4.1 Enhanced Daily Cron

The existing cron at `src/routes/api/cron/milestones.ts` must be extended to support:

1. **Advance window** — create `pending` milestone events N days before the actual date (configurable per milestone type via `advanceNoticeDays`).
2. **Per-type celebration mode** — read from `workspace_milestone_configs` instead of the single `workspaces.celebrationMode` column.
3. **Custom milestones** — evaluate custom trigger rules.
4. **Pile-on timing** — set `pileOnOpensAt` and `pileOnClosesAt` on the milestone event.
5. **Points awarding** — auto-award points from workspace budget.
6. **Opt-out respect** — skip members with `birthdayOptOut = true`.
7. **Notifications** — send the correct notification type based on celebration mode.

### 4.2 Cron Route Implementation

```typescript
// src/routes/api/cron/milestones.ts
import { createFileRoute } from '@tanstack/react-router'
import { eq, and, sql, or, isNull, inArray } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  workspaces,
  workspaceMembers,
  milestoneEvents,
  workspaceMilestoneConfigs,
  customMilestoneTypes,
  nods,
  nodRecipients,
  users,
  notifications,
  pointsTransactions,
} from '@/lib/db/schema'
import { generateSlug } from '@/lib/slug'

export const Route = createFileRoute('/api/cron/milestones')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }
        const result = await processMilestones()
        return Response.json(result)
      },
    },
  },
})

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result
}

function formatDate(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function buildDefaultTemplate(
  type: 'birthday' | 'work_anniversary',
  memberName: string,
  years: number | null,
): string {
  if (type === 'birthday') {
    return `<p>Happy Birthday, ${memberName}! 🎂</p>`
  }
  const yearLabel = years === 1 ? 'year' : 'years'
  return `<p>Happy ${years}-${yearLabel} Work Anniversary, ${memberName}! 🎉</p>`
}

function renderTemplate(
  template: string,
  memberName: string,
  years: number | null,
  milestoneName: string,
): string {
  return template
    .replace(/\{\{memberName\}\}/g, memberName)
    .replace(/\{\{years\}\}/g, String(years ?? ''))
    .replace(/\{\{milestoneName\}\}/g, milestoneName)
}

async function processMilestones() {
  const now = new Date()
  const today = {
    year: now.getUTCFullYear(),
    month: now.getUTCMonth() + 1,
    day: now.getUTCDate(),
  }
  const todayStr = formatDate(now)
  const isNonLeapYear = !isLeapYear(today.year)

  const stats = {
    workspacesProcessed: 0,
    birthdaysFound: 0,
    anniversariesFound: 0,
    customMilestonesFound: 0,
    nodsCreated: 0,
    notificationsSent: 0,
    pointsAwarded: 0,
    timestamp: now.toISOString(),
  }

  // ---- Step 1: Fetch workspaces with any celebration enabled ----
  const activeWorkspaces = await db
    .select({
      id: workspaces.id,
      ownerId: workspaces.ownerId,
      name: workspaces.name,
      slug: workspaces.slug,
      autoCelebrateBirthdays: workspaces.autoCelebrateBirthdays,
      autoCelebrateAnniversaries: workspaces.autoCelebrateAnniversaries,
      celebrationMode: workspaces.celebrationMode,
    })
    .from(workspaces)
    .where(
      and(
        eq(workspaces.subscriptionStatus, 'active'),
        or(
          eq(workspaces.autoCelebrateBirthdays, true),
          eq(workspaces.autoCelebrateAnniversaries, true),
        ),
      ),
    )

  for (const ws of activeWorkspaces) {
    // ---- Step 2: Load per-type configs (fall back to workspace-level defaults) ----
    const configs = await db
      .select()
      .from(workspaceMilestoneConfigs)
      .where(eq(workspaceMilestoneConfigs.workspaceId, ws.id))

    const birthdayConfig = configs.find((c) => c.milestoneType === 'birthday') ?? {
      enabled: ws.autoCelebrateBirthdays,
      celebrationMode: ws.celebrationMode ?? 'auto_post',
      advanceNoticeDays: 0,
      pileOnEnabled: true,
      pileOnDeadlineDays: 1,
      autoPostTemplate: null,
      pointsToAward: 0,
    }

    const anniversaryConfig = configs.find((c) => c.milestoneType === 'work_anniversary') ?? {
      enabled: ws.autoCelebrateAnniversaries,
      celebrationMode: ws.celebrationMode ?? 'auto_post',
      advanceNoticeDays: 0,
      pileOnEnabled: false,
      pileOnDeadlineDays: 0,
      autoPostTemplate: null,
      pointsToAward: 0,
    }

    // ---- Step 3: For each enabled built-in type, find matching members ----
    // The cron checks TWO date windows:
    //   a) "Event is today" — for auto_post or day-of notification.
    //   b) "Event is in N days" — for advance notice and pile-on opening.
    //
    // Built-in: match month/day of dateOfBirth or employmentStartDate.
    // Custom: evaluate trigger rules separately.

    // ... (process birthdays, anniversaries, custom milestones)
    // ... (create milestone_events, nods, notifications, award points)
    // ... (details follow the same pattern as the existing cron but per-config)

    stats.workspacesProcessed++
  }

  return stats
}
```

### 4.3 Cron Logic — Detailed Pseudocode

```
FOR each active workspace:
  Load workspace_milestone_configs rows for this workspace.
  Fall back to workspace-level booleans/celebrationMode if no config row exists.

  FOR each enabled built-in type (birthday, work_anniversary):
    config = matching config row or default

    // --- Day-of processing ---
    Find members whose date matches TODAY (month/day).
    Handle Feb 29 birthdays on non-leap years (celebrate on Feb 28).
    Respect birthdayOptOut for birthday type.
    Skip if milestone_event already exists for (workspace, member, type, today) — unique constraint.

    FOR each matching member:
      IF config.celebrationMode == 'auto_post':
        Create nod with postType='milestone', using config.autoPostTemplate or default.
        Create nodRecipient linking to the member.
        Create milestone_event with status='auto_posted', link nodId.
        IF config.pointsToAward > 0:
          Award points to member's redeemable balance from workspace budget.
          Create points_transaction with type='received', refType='milestone', refId=milestoneEvent.id.

      ELSE IF config.celebrationMode == 'notify_manager':
        Create milestone_event with status='notified'.
        Send notification (type='milestone_manager_nudge') to member's manager.
        If member has no manager, notify workspace admins.

      ELSE IF config.celebrationMode == 'notify_team':
        Create milestone_event with status='notified'.
        Send notification (type='milestone_team_nudge') to all active workspace members.

    // --- Advance notice processing ---
    IF config.advanceNoticeDays > 0:
      Find members whose date matches (today + advanceNoticeDays days).
      FOR each:
        Create milestone_event with status='pending'.
        Set pileOnOpensAt = now (if pileOnEnabled).
        Set pileOnClosesAt = eventDate - pileOnDeadlineDays.
        Send notification (type='milestone_upcoming') to relevant parties.

  // --- Custom milestone processing ---
  Load active custom_milestone_types for this workspace.
  FOR each custom type:
    Load its workspace_milestone_config.
    Evaluate trigger rule:
      IF triggerType == 'days_after_employment_start':
        Find members where (today - employmentStartDate) == triggerDays.
      IF triggerType == 'annual_employment_date':
        Find members where month/day of employmentStartDate == today
        AND (triggerDays IS NULL OR years_of_service == triggerDays).
      IF triggerType == 'manual':
        Skip (handled via manual trigger function).

    Process each matching member using same auto_post / notify flow as built-in.
```

### 4.4 Timezone Handling

The cron runs on UTC. "Today" is determined by `new Date().getUTCDate()`. This means:

- A member in UTC+12 (e.g., New Zealand) whose birthday is July 14 will have their milestone detected when it is July 14 00:00 UTC, which is already July 14 12:00 in NZ. This is acceptable for a daily cron.
- Future enhancement: add a `timezone` column to `workspaces` and adjust date matching per workspace. For now, UTC is the reference.

### 4.5 Vercel Cron Configuration

```json
// vercel.json (addition to existing crons array)
{
  "crons": [
    {
      "path": "/api/cron/milestones",
      "schedule": "0 6 * * *"
    }
  ]
}
```

Runs daily at 06:00 UTC to catch most time zones' "morning."

---

## 5. Server Functions

All functions go in `src/lib/workspace-milestones.functions.ts`.

### 5.1 getMilestoneEvents

```typescript
import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

const getMilestoneEventsSchema = z.object({
  workspaceId: z.string().uuid(),
  status: z
    .enum(['pending', 'auto_posted', 'notified', 'completed', 'skipped'])
    .optional(),
  type: z.enum(['birthday', 'work_anniversary']).optional(),
  upcoming: z.boolean().optional(), // If true, return events with eventDate >= today
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).default(0),
})

export const getMilestoneEvents = createServerFn({ method: 'GET' })
  .validator(getMilestoneEventsSchema)
  .handler(async ({ data }) => {
    // Verify caller is a member of the workspace.
    // Query milestone_events joined with workspace_members and users.
    // Filter by status, type, upcoming as requested.
    // Return: id, memberName, memberAvatarUrl, type, eventDate, yearsOfService,
    //         status, nodId, pileOnOpensAt, pileOnClosesAt, pointsAwarded,
    //         messageCount (count of milestone_messages).
    // Order by eventDate ASC for upcoming, DESC for past.
  })
```

### 5.2 getMilestoneEvent

```typescript
const getMilestoneEventSchema = z.object({
  milestoneEventId: z.string().uuid(),
  workspaceId: z.string().uuid(),
})

export const getMilestoneEvent = createServerFn({ method: 'GET' })
  .validator(getMilestoneEventSchema)
  .handler(async ({ data }) => {
    // Verify caller is a member of the workspace.
    // Return full milestone event detail including:
    //   - All milestone_messages (pile-on) with author name, avatar, message, GIF, createdAt.
    //   - Linked nod (if auto_posted) with reactions and comments.
    //   - Config for this milestone type (celebration mode, points).
  })
```

### 5.3 addMilestoneMessage

```typescript
const addMilestoneMessageSchema = z.object({
  milestoneEventId: z.string().uuid(),
  workspaceId: z.string().uuid(),
  messageBody: z.string().min(1).max(2000),
  gifUrl: z.string().url().max(500).optional(),
})

export const addMilestoneMessage = createServerFn({ method: 'POST' })
  .validator(addMilestoneMessageSchema)
  .handler(async ({ data }) => {
    // Verify caller is a member of the workspace.
    // Verify the milestone event belongs to this workspace.
    // Verify pile-on is still open (now < pileOnClosesAt, or pileOnClosesAt is null for open-ended).
    // Verify caller is NOT the celebrant (you can't write in your own card).
    // Upsert into milestone_messages (unique on milestoneEventId + authorMemberId).
    // Return the created/updated message.
  })
```

### 5.4 skipMilestoneEvent

```typescript
const skipMilestoneEventSchema = z.object({
  milestoneEventId: z.string().uuid(),
  workspaceId: z.string().uuid(),
})

export const skipMilestoneEvent = createServerFn({ method: 'POST' })
  .validator(skipMilestoneEventSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin.
    // Update milestone_event status to 'skipped'.
    // If a nod was already created (auto_posted), soft-delete it (set deletedAt).
    // If points were already awarded, reverse them (create adjustment transaction).
  })
```

### 5.5 getMilestoneSettings

```typescript
const getMilestoneSettingsSchema = z.object({
  workspaceId: z.string().uuid(),
})

export const getMilestoneSettings = createServerFn({ method: 'GET' })
  .validator(getMilestoneSettingsSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin.
    // Return:
    //   - workspace-level flags (autoCelebrateBirthdays, autoCelebrateAnniversaries).
    //   - All workspace_milestone_configs rows for this workspace.
    //   - All custom_milestone_types for this workspace.
  })
```

### 5.6 updateMilestoneSettings

```typescript
const updateMilestoneSettingsSchema = z.object({
  workspaceId: z.string().uuid(),
  autoCelebrateBirthdays: z.boolean().optional(),
  autoCelebrateAnniversaries: z.boolean().optional(),
  configs: z
    .array(
      z.object({
        milestoneType: z.enum(['birthday', 'work_anniversary']).optional(),
        customMilestoneTypeId: z.string().uuid().optional(),
        enabled: z.boolean(),
        celebrationMode: z.enum(['auto_post', 'notify_manager', 'notify_team']),
        advanceNoticeDays: z.number().int().min(0).max(30),
        pileOnEnabled: z.boolean(),
        pileOnDeadlineDays: z.number().int().min(0).max(14),
        autoPostTemplate: z.string().max(2000).nullable(),
        pointsToAward: z.number().int().min(0).max(10000),
      }),
    )
    .optional(),
})

export const updateMilestoneSettings = createServerFn({ method: 'POST' })
  .validator(updateMilestoneSettingsSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin.
    // Update workspace-level flags if provided.
    // Upsert workspace_milestone_configs rows.
    // Return updated settings.
  })
```

### 5.7 createCustomMilestoneType

```typescript
const createCustomMilestoneTypeSchema = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  icon: z.string().max(10).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  triggerType: z.enum([
    'days_after_employment_start',
    'annual_employment_date',
    'manual',
  ]),
  triggerDays: z.number().int().min(1).max(36500).nullable(),
})

export const createCustomMilestoneType = createServerFn({ method: 'POST' })
  .validator(createCustomMilestoneTypeSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin.
    // Validate triggerDays is set for non-manual trigger types.
    // Insert into custom_milestone_types.
    // Auto-create a workspace_milestone_configs row with defaults.
    // Return the new custom milestone type.
  })
```

### 5.8 updateCustomMilestoneType

```typescript
const updateCustomMilestoneTypeSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  icon: z.string().max(10).optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  triggerType: z
    .enum(['days_after_employment_start', 'annual_employment_date', 'manual'])
    .optional(),
  triggerDays: z.number().int().min(1).max(36500).nullable().optional(),
  isActive: z.boolean().optional(),
})

export const updateCustomMilestoneType = createServerFn({ method: 'POST' })
  .validator(updateCustomMilestoneTypeSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin.
    // Verify the custom type belongs to this workspace.
    // Update custom_milestone_types row.
    // Return updated type.
  })
```

### 5.9 deleteCustomMilestoneType

```typescript
const deleteCustomMilestoneTypeSchema = z.object({
  id: z.string().uuid(),
  workspaceId: z.string().uuid(),
})

export const deleteCustomMilestoneType = createServerFn({ method: 'POST' })
  .validator(deleteCustomMilestoneTypeSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin.
    // Soft-delete: set isActive = false (preserves historical milestone_events).
    // Also disable the associated workspace_milestone_config.
    // Cancel any pending milestone_events for this custom type (set status = 'skipped').
  })
```

### 5.10 triggerMilestonePost

```typescript
const triggerMilestonePostSchema = z.object({
  milestoneEventId: z.string().uuid(),
  workspaceId: z.string().uuid(),
})

export const triggerMilestonePost = createServerFn({ method: 'POST' })
  .validator(triggerMilestonePostSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin.
    // Load the milestone event (must be in 'pending' or 'notified' status).
    // Create a nod with postType='milestone'.
    // Create nodRecipient for the celebrant.
    // Update milestone_event: status='auto_posted', set nodId.
    // Award points if configured and not yet awarded.
    // Return the created nod.
  })
```

### 5.11 updateMemberMilestoneData

```typescript
const updateMemberMilestoneDataSchema = z.object({
  workspaceId: z.string().uuid(),
  memberId: z.string().uuid(),
  dateOfBirth: z.string().date().nullable().optional(),
  employmentStartDate: z.string().date().nullable().optional(),
})

export const updateMemberMilestoneData = createServerFn({ method: 'POST' })
  .validator(updateMemberMilestoneDataSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin OR is the member themselves
    //   (members can set initially, but once set, only admin can change).
    // Update workspace_members row.
    // If dates changed, cancel any pending milestone_events that were based on the old dates.
    // Return updated member.
  })
```

### 5.12 bulkImportMilestoneData

```typescript
const bulkImportMilestoneDataSchema = z.object({
  workspaceId: z.string().uuid(),
  rows: z.array(
    z.object({
      email: z.string().email(),
      dateOfBirth: z.string().date().nullable().optional(),
      employmentStartDate: z.string().date().nullable().optional(),
    }),
  ).min(1).max(500),
})

export const bulkImportMilestoneData = createServerFn({ method: 'POST' })
  .validator(bulkImportMilestoneDataSchema)
  .handler(async ({ data }) => {
    // Verify caller is workspace admin.
    // For each row:
    //   Find workspace_member by email (join through users table).
    //   If member found, update dateOfBirth and/or employmentStartDate.
    //   If member not found, skip and record in errors array.
    // Return: { updated: number, skipped: number, errors: { email, reason }[] }
  })
```

### 5.13 toggleBirthdayOptOut

```typescript
const toggleBirthdayOptOutSchema = z.object({
  workspaceId: z.string().uuid(),
  optOut: z.boolean(),
})

export const toggleBirthdayOptOut = createServerFn({ method: 'POST' })
  .validator(toggleBirthdayOptOutSchema)
  .handler(async ({ data }) => {
    // Get current user's session, find their workspace membership.
    // Update workspace_members.birthdayOptOut.
    // If opting out, cancel any pending birthday milestone_events for this member.
    // Return updated membership.
  })
```

### 5.14 getUpcomingMilestones

```typescript
const getUpcomingMilestonesSchema = z.object({
  workspaceId: z.string().uuid(),
  days: z.number().int().min(1).max(90).default(14),
})

export const getUpcomingMilestones = createServerFn({ method: 'GET' })
  .validator(getUpcomingMilestonesSchema)
  .handler(async ({ data }) => {
    // Verify caller is a member of the workspace.
    // Find members whose dateOfBirth or employmentStartDate month/day
    //   falls within the next N days.
    // Also check custom milestones with 'days_after_employment_start' trigger.
    // Return: memberName, avatarUrl, milestoneType, eventDate, daysUntil, yearsOfService.
    // Exclude members with birthdayOptOut for birthday entries.
    // Order by daysUntil ASC.
  })
```

---

## 6. UI/UX Flow

### 6.1 Milestone Feed Post Card

Located in: `src/components/workspace/milestone-feed-card.tsx`

**Birthday post card:**
- Confetti border gradient (warm tones from brand palette).
- Cake icon (from lucide-react: `Cake`) in top-left.
- Header: "Happy Birthday, [Name]!" with celebrant avatar.
- If pile-on messages exist: expandable "Open Birthday Card" section.
  - Shows each team member's message with their avatar, name, and optional GIF.
  - Scroll container if more than 4 messages.
- Below the card: standard nod reaction bar and comments.
- If points were awarded: small badge "Received 50 points".

**Anniversary post card:**
- Trophy icon (from lucide-react: `Trophy`) in top-left.
- Prominent years badge: large circular element showing "3" with "YEARS" label.
- Header: "Happy 3-Year Work Anniversary, [Name]!"
- Joining date shown in smaller text.
- Below: reaction bar and comments (no pile-on section for anniversaries by default).

**Custom milestone card:**
- Admin-chosen emoji icon.
- Admin-chosen accent color for the border.
- Header: "[Custom Milestone Name] - [Name]!"
- Description text from the custom milestone type.

### 6.2 Birthday Card Pile-On View

Located in: `src/components/workspace/birthday-card.tsx`

When a birthday pile-on is open (before `pileOnClosesAt`):
- Banner at top of feed or dashboard: "[Name]'s birthday is in 3 days! Add your message to the card."
- Clicking opens a modal or inline editor:
  - Text area (max 2000 chars).
  - GIF picker button (Giphy/Tenor integration, or paste URL).
  - "Add to Card" submit button.
  - Preview of existing messages from other team members (to avoid duplicates/inspire).
- The celebrant CANNOT see the card or the banner until the birthday (hidden from their view).

After `pileOnClosesAt` (the birthday):
- The card is sealed and published as part of the milestone feed post.
- No more additions; the card section becomes read-only.

### 6.3 Milestone Settings Page (Admin)

Located in: `src/routes/_protected/workspace.$slug/settings.tsx` (new tab/section: "Milestones")

Layout:
- **Built-in Milestones** section:
  - Toggle row: "Celebrate Birthdays" — on/off switch.
    - Expanded settings (when on): celebration mode dropdown, advance notice days, pile-on toggle, pile-on deadline, points to award, custom template textarea.
  - Toggle row: "Celebrate Work Anniversaries" — same expanded settings.

- **Custom Milestones** section:
  - List of existing custom milestone types with edit/delete/toggle actions.
  - "Add Custom Milestone" button opening a form:
    - Name, description, icon (emoji picker), color (color picker).
    - Trigger type dropdown: "X days after start date", "Yearly on start date", "Manual".
    - Trigger days input (conditional on trigger type).
  - Each custom milestone has its own celebration config (expandable, same fields as built-in).

- **Privacy** section:
  - Note: "Members can opt out of birthday celebrations in their profile."
  - Toggle: "Show birthday month/day to all members" (default on). If off, only admins see DOB.

### 6.4 Member Profile — Milestone Data

Located in: existing member profile section within workspace settings or team view.

Fields:
- **Date of Birth**: date picker. If the member has not set it yet, they can set it. Once set, only admins can edit. Shows month/day to other members (e.g., "July 14"), full date to admins.
- **Employment Start Date**: date picker. Editable by member initially, then admin-only. Visible to all.
- **Birthday Celebrations**: toggle — "Opt out of birthday celebrations in this workspace."

### 6.5 Upcoming Milestones Dashboard Widget

Located in: `src/components/workspace/upcoming-milestones-widget.tsx`

Shown on the workspace dashboard (`workspace.$slug/dashboard.tsx`).

- Title: "Upcoming Milestones" with a calendar icon.
- List of next 14 days' milestones, grouped by date.
- Each entry: avatar, name, milestone type icon, "in X days" badge.
- "View all" link to a dedicated milestones page or filtered feed.
- Empty state: "No upcoming milestones in the next 14 days."

### 6.6 Bulk Import Modal

Located in: `src/components/workspace/bulk-import-milestone-modal.tsx`

Triggered from: Milestone settings page or team/members page.

Flow:
1. "Import Dates" button opens modal.
2. Instructions: "Upload a CSV with columns: email, date_of_birth (YYYY-MM-DD), employment_start_date (YYYY-MM-DD). Leave a column empty to skip."
3. File input accepting `.csv`.
4. Client-side CSV parsing (papaparse or manual) with preview table showing first 5 rows.
5. "Import" button calls `bulkImportMilestoneData`.
6. Result summary: "Updated 45 members. 3 emails not found. 2 rows had invalid dates."
7. Download error report as CSV (if errors).

---

## 7. Pile-On Mechanics

### 7.1 Birthday Pile-On (Pre-Event Collection)

Timeline:
```
Day -7 (configurable):  Pile-on opens. System creates milestone_event with status='pending'.
                         pileOnOpensAt = now.
                         Notification sent to team: "[Name]'s birthday is in 7 days! Add your message."

Day -3:                  Reminder notification: "3 days left to add to [Name]'s birthday card."

Day -1 (configurable):  pileOnClosesAt. Card is sealed.
                         Notification: "The birthday card for [Name] is ready!"

Day 0 (Birthday):       Auto-post publishes the nod with postType='milestone'.
                         The card (all pile-on messages) is embedded in the post.
                         milestone_event status -> 'auto_posted'.
                         Points awarded.
```

### 7.2 Anniversary Pile-On (Post-Event)

For work anniversaries, pile-on works differently:
- The milestone post is created on the day of the anniversary.
- After posting, team members can add pile-on messages (like a guestbook).
- No pre-event collection period by default (though configurable if the admin enables it).
- `pileOnClosesAt` can be set to N days after the event date, or null for open-ended.

### 7.3 Pile-On Messages vs. Comments

| Aspect | Pile-On Messages | Comments |
|--------|------------------|----------|
| Storage | `milestone_messages` table | `nod_responses` table |
| Display | Inside the card UI (expanded section) | Below the card in the feed |
| Timing | Before and/or after event (configurable) | After the post is published |
| Limit | One per member per milestone | Unlimited |
| Visibility | Hidden from celebrant until published (birthday) | Visible immediately |
| Content | Text + optional GIF | Text only |

### 7.4 Celebrant Visibility

For birthday pile-ons:
- The celebrant CANNOT see the milestone_event, the pile-on banner, or any pile-on messages until their birthday (when the post is published).
- Server functions must check: if the requesting user is the celebrant AND the milestone is still in `pending` status, return null / hide the data.
- The feed query must exclude pending birthday milestone posts from the celebrant's view.

For anniversaries (post-event pile-on):
- The celebrant CAN see everything immediately since the post is published on the day.

---

## 8. Points Integration

### 8.1 Auto-Award Points

When a milestone is celebrated (status transitions to `auto_posted` or `completed`):

1. Read `pointsToAward` from the milestone's `workspace_milestone_configs` row.
2. If `pointsToAward > 0`:
   - Check workspace `giftBudgetRemaining` can cover the point value (points * `workspace.pointValue`).
   - Debit workspace budget.
   - Credit member's `pointsRedeemableBalance`.
   - Insert `points_transactions` row:
     ```
     type: 'received'
     balanceType: 'redeemable'
     points: pointsToAward
     refType: 'milestone'
     refId: milestoneEvent.id
     ```
   - Record `pointsAwarded` on the milestone_event.

### 8.2 Suggested Points Defaults

| Milestone | Default Points |
|-----------|---------------|
| Birthday | 50 |
| 1-year anniversary | 100 |
| 2-year anniversary | 100 |
| 3-year anniversary | 200 |
| 5-year anniversary | 500 |
| 10-year anniversary | 1000 |
| Custom milestones | 0 (admin sets) |

These are suggestions shown in the settings UI. The admin sets the actual value in `workspace_milestone_configs.pointsToAward`.

Note: For anniversaries, the points value is a single config. Tiered points (more for longer tenure) would require either:
- A `pointsTiers` JSONB column on `workspace_milestone_configs` (e.g., `[{years: 5, points: 500}, {years: 10, points: 1000}]`), OR
- Separate custom milestone types for each tier ("5-Year Club", "10-Year Club").

Recommendation: Use the `pointsTiers` JSONB approach for simplicity:

```typescript
// On workspace_milestone_configs:
pointsTiers: jsonb('points_tiers'),
// Schema: Array<{ minYears: number, points: number }>
// Example: [{ minYears: 1, points: 100 }, { minYears: 5, points: 500 }, { minYears: 10, points: 1000 }]
// null = use flat pointsToAward for all.
```

### 8.3 Budget Guard

If the workspace budget is insufficient to cover the points:
- The milestone is still celebrated (post is created).
- Points are NOT awarded.
- A notification is sent to workspace admins: "Budget depleted: could not award [X] points for [Name]'s [milestone]."
- The milestone_event.pointsAwarded remains 0.

---

## 9. Notifications

### 9.1 Notification Matrix

| Trigger | Type | Recipients | Timing |
|---------|------|-----------|--------|
| Pile-on opens for birthday | `milestone_upcoming` | All workspace members (except celebrant) | N days before event |
| Pile-on reminder | `milestone_pile_on_reminder` | Members who haven't contributed yet | Midpoint of pile-on window |
| Manager nudge (notify_manager mode) | `milestone_manager_nudge` | Member's manager (or admins if no manager) | Day of event |
| Team nudge (notify_team mode) | `milestone_team_nudge` | All workspace members | Day of event |
| Milestone auto-posted | `milestone_upcoming` | Celebrant | Day of event |
| Points awarded | `points_received` | Celebrant | Day of event |
| Budget depleted | `budget_low` | Workspace admins | Day of event |

### 9.2 Notification Data Payload

```typescript
// notifications.data JSONB structure for milestone notifications:
{
  workspaceId: string
  workspaceSlug: string
  milestoneEventId: string
  memberId: string        // The celebrant
  memberName: string
  milestoneType: string   // 'birthday' | 'work_anniversary' | custom name
  eventDate: string       // ISO date
  yearsOfService?: number
  nodId?: string          // If auto-posted, link to the feed post
}
```

### 9.3 Email Notifications

For `notify_manager` and `notify_team` modes, send email via the existing email infrastructure (`src/lib/email.ts`):

- Subject: "[Workspace Name] - [Member Name]'s [Birthday/Work Anniversary] is today!"
- Body: Brief message with a CTA button linking to the workspace feed or a "Send Recognition" page.

For pile-on reminders:
- Subject: "[Member Name]'s birthday is in [X] days - add your message!"
- Body: Instructions to add to the birthday card with a direct link.

---

## 10. Privacy Controls

### 10.1 Birthday Opt-Out

- `workspace_members.birthdayOptOut` (boolean, default false).
- When true: the cron skips this member for birthday milestones entirely.
- The member can toggle this in their workspace profile settings.
- Admins can see who has opted out but cannot override (member's choice).

### 10.2 Date of Birth Visibility

- **Admins** see the full date (YYYY-MM-DD) in the member management view.
- **Other members** see only month and day (e.g., "July 14") in:
  - The upcoming milestones widget.
  - The member's workspace profile card.
- **Server enforcement**: the `getUpcomingMilestones` and member profile server functions must strip the year from `dateOfBirth` before returning to non-admin callers.

### 10.3 Employment Start Date

- Visible to all workspace members (not sensitive).
- Full date shown in member profiles and milestone posts.

### 10.4 Pile-On Message Privacy

- Pile-on messages for birthdays are hidden from the celebrant until the birthday.
- After publication, all pile-on messages are visible to all workspace members.
- A member can edit or delete their own pile-on message before the card is sealed (`pileOnClosesAt`).
- After sealing, messages are immutable.

---

## 11. Edge Cases & Validation

### 11.1 Missing Data

- **No dateOfBirth set**: Skip for birthday milestones. Do not log an error. The upcoming milestones widget can show a prompt: "Set your birthday to be celebrated!"
- **No employmentStartDate set**: Skip for anniversary and custom milestones that depend on it. Same prompt approach.

### 11.2 Anniversary Calculation

- Member hired on July 14, 2024. First anniversary is July 14, 2025 (1 year).
- Member hired on January 31. Anniversary in February? No edge case here since the anniversary is always on the original month/day. If month/day doesn't exist (e.g., hired Feb 29 in a leap year), follow the Feb 29 rule below.

### 11.3 Leap Year Birthdays (February 29)

- In leap years: milestone fires on Feb 29 as expected.
- In non-leap years: milestone fires on Feb 28.
- The existing cron already handles this via `checkFeb29`: on Feb 28 of non-leap years, it matches members with DOB of Feb 28 OR Feb 29.
- Same logic applies to `employmentStartDate`.

### 11.4 Member Leaves Workspace

- When a workspace member's `status` changes to anything other than `'active'` (or the member row is deleted):
  - The cron already filters for `status = 'active'`, so no new milestones will be created.
  - Any existing `pending` milestone_events for this member should be updated to `skipped`.
  - Implementation: add a check in the member removal/deactivation flow, or let the cron's next run naturally skip them (since the member won't match the active filter). Pending events remain as `pending` but never transition — acceptable, but cleaner to cancel them.

### 11.5 Timezone Considerations

- The cron uses UTC for "today" determination.
- A member whose birthday is July 14 in UTC+5 will have their milestone detected when UTC reaches July 14, which is late evening July 13 in UTC-7. This is an acceptable tradeoff for v1.
- Future: workspace-level timezone setting for precise date matching.

### 11.6 Duplicate Prevention

- The unique constraint on `milestone_events(workspaceId, memberId, type, eventDate)` prevents duplicate events.
- The cron uses `.onConflictDoNothing()` when inserting, so re-running the cron on the same day is safe.
- For custom milestones: the unique constraint key includes `type` (which is the enum value) but custom milestones share the same base type or need a different approach. Since custom milestones use `customMilestoneTypeId` rather than extending the enum, the unique constraint should be extended: `(workspaceId, memberId, type, customMilestoneTypeId, eventDate)` with a partial unique index for nulls.

### 11.7 Custom Milestone Validation

- `triggerType = 'days_after_employment_start'` requires `triggerDays > 0`.
- `triggerType = 'annual_employment_date'` allows `triggerDays` to be null (fire every year) or a specific year number.
- `triggerType = 'manual'` ignores `triggerDays`.
- Attempting to create a custom milestone with `triggerType = 'days_after_employment_start'` and `triggerDays = null` returns a validation error.
- Custom milestone names must be unique per workspace (enforced by DB constraint).

### 11.8 Workspace Downgrade

- If a workspace's subscription lapses (`subscriptionStatus != 'active'`), the cron skips it entirely.
- Pending milestone events are NOT cancelled (they resume if the subscription is restored).
- If the subscription is restored after the event date passed, those milestones remain in `pending` status. The admin can manually trigger or skip them.

### 11.9 Points Overflow

- Points are stored as integers. The max value for `pointsToAward` is capped at 10,000 in the Zod schema.
- `pointsRedeemableBalance` on `workspace_members` is also an integer. No overflow risk for practical values.

### 11.10 Concurrent Cron Execution

- If the cron is triggered twice simultaneously (e.g., by a retry), the unique constraint on `milestone_events` with `.onConflictDoNothing()` ensures no duplicates.
- Nod creation is not idempotent, but since it only happens when the milestone_event insert succeeds, the unique constraint guards this too.

---

## 12. Acceptance Criteria

### Cron & Event Detection
- [ ] Daily cron detects birthdays matching today's month/day and creates milestone_events.
- [ ] Daily cron detects work anniversaries matching today's month/day (for members with 1+ years) and creates milestone_events.
- [ ] Feb 29 birthdays/anniversaries are celebrated on Feb 28 in non-leap years.
- [ ] Members with `birthdayOptOut = true` are skipped for birthday milestones.
- [ ] Members with `status != 'active'` are skipped.
- [ ] Members without `dateOfBirth` set are skipped for birthdays (no error).
- [ ] Members without `employmentStartDate` set are skipped for anniversaries (no error).
- [ ] Duplicate milestone_events are prevented (unique constraint, onConflictDoNothing).
- [ ] Workspaces with inactive subscriptions are skipped.

### Celebration Modes
- [ ] `auto_post` mode: system creates a nod with `postType='milestone'` and links it to the milestone_event.
- [ ] `notify_manager` mode: manager receives in-app notification and email. No auto-post.
- [ ] `notify_team` mode: all active members receive in-app notification. No auto-post.
- [ ] Celebration mode is configurable per milestone type (birthday, anniversary, custom).

### Feed Display
- [ ] Milestone posts render with distinct visual: confetti border, milestone icon.
- [ ] Birthday posts show cake icon and expandable birthday card section.
- [ ] Anniversary posts show years-of-service badge prominently.
- [ ] Custom milestone posts show admin-configured icon and accent color.
- [ ] Milestone posts support reactions and comments like regular nods.

### Pile-On
- [ ] Birthday pile-on card opens N days before the birthday (configurable).
- [ ] Team members can add one text message + optional GIF per birthday card.
- [ ] The celebrant cannot see the pile-on card or messages until their birthday.
- [ ] Pile-on closes at the configured deadline (pileOnClosesAt).
- [ ] After the deadline, the sealed card is published as part of the milestone feed post.
- [ ] Members can edit/delete their pile-on message before the deadline.
- [ ] Pile-on messages render inside the card; regular comments render below.
- [ ] Anniversary pile-on (if enabled) works post-event with open-ended or timed closing.

### Configuration (Admin)
- [ ] Admin can toggle birthday and anniversary celebrations independently.
- [ ] Admin can set celebration mode, advance notice days, pile-on toggle, points per milestone type.
- [ ] Admin can provide a custom auto-post template with `{{memberName}}`, `{{years}}`, `{{milestoneName}}` placeholders.
- [ ] Admin can create custom milestone types with name, icon, color, trigger rule.
- [ ] Admin can edit and deactivate custom milestone types.
- [ ] Deactivating a custom type cancels its pending events (sets status to `skipped`).

### Points
- [ ] Points are auto-awarded from workspace budget when a milestone is celebrated.
- [ ] Points amount is configurable per milestone type.
- [ ] Anniversary points support tiered values based on years of service (pointsTiers).
- [ ] If workspace budget is insufficient, milestone is still celebrated but points are not awarded; admin is notified.
- [ ] Points transaction is recorded with `refType='milestone'` and `refId=milestoneEvent.id`.

### Privacy
- [ ] Members can opt out of birthday celebrations via profile toggle.
- [ ] Date of birth shows only month/day to non-admin members.
- [ ] Employment start date is visible to all members.
- [ ] Pile-on messages are hidden from the celebrant until the birthday.

### Member Data Management
- [ ] Members can set their own dateOfBirth and employmentStartDate initially.
- [ ] Once set, only workspace admins can edit dateOfBirth and employmentStartDate.
- [ ] Admin can bulk-import dates via CSV upload.
- [ ] Bulk import reports: updated count, skipped (email not found), errors (invalid data).

### Admin Actions
- [ ] Admin can skip a pending milestone event (status -> skipped).
- [ ] Skipping reverses any already-awarded points.
- [ ] Skipping soft-deletes any already-created nod.
- [ ] Admin can manually trigger a celebration for a pending/notified milestone.

### Dashboard & Navigation
- [ ] Upcoming milestones widget shows next 14 days of milestones on workspace dashboard.
- [ ] Widget excludes opted-out members for birthdays.
- [ ] Widget shows milestone type icon, member name, and "in X days" badge.
- [ ] Empty state shown when no milestones are upcoming.

### Notifications
- [ ] Advance notice notification sent N days before milestone (configurable).
- [ ] Pile-on reminder sent at midpoint of pile-on window to non-contributors.
- [ ] Manager nudge sent on event day in notify_manager mode.
- [ ] Team nudge sent on event day in notify_team mode.
- [ ] Celebrant notified when milestone post is published.
- [ ] Points-received notification sent when points are awarded.
- [ ] Budget-low notification sent to admins when points cannot be awarded.
