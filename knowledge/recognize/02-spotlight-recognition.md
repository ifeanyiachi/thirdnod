# 02 — Spotlight Recognition

> Product 2 of 6 in the Recognize suite.
> Depends on: `01-peer-recognition.md` (postType column, feed unification).
> Related: `04-badges.md` (badge attachment), `03-milestones.md` (auto-spotlight option).

---

## 1. Overview

### What is a Spotlight?

A Spotlight is a formal, high-visibility recognition post created by workspace leadership (admins or managers) to celebrate individuals or teams in front of the entire company. It appears in the unified recognition feed alongside peer-to-peer nods, but with prominent visual treatment: a hero/banner image, a "Spotlight" badge, and optional pinning to the top of the feed.

### How it differs from Peer-to-Peer Recognition

| Dimension | Peer-to-Peer (P2P) Nod | Spotlight |
|---|---|---|
| Who creates | Any workspace member | Admins; managers if permitted |
| Visual weight | Standard card | Large card with hero image, badge, pinned indicator |
| Points source | Sender's monthly allowance | Workspace spotlight budget (admin-controlled pool) |
| Points range | Typically 1-100 | Up to workspace-defined max (e.g. 1,000+) |
| Approval | None | Optional admin approval for manager-created spotlights |
| Feed position | Chronological | Pinned to top for configurable duration, then chronological |
| Scheduling | Not supported in P2P | Supported — schedule for a future date/time |
| Attachments | Basic customization JSONB | Hero image, digital badge/certificate attachment |
| Recipients | Single person | One or multiple (team spotlight) |

### Who can create Spotlights

- **Workspace admins** (`workspace_admin` role): always permitted.
- **Managers** (`manager` role): permitted when `spotlightSettings.managersCanCreate` is `true` (default: `true`).
- **Members** (`member` role): never. Members can react to and comment on spotlights but cannot create them.

---

## 2. User Stories

### US-01: Manager creates a spotlight for a team member
As a **manager**, I want to create a Spotlight post for a direct report who delivered outstanding work, so that the entire workspace sees a formal, prominent celebration of their achievement.

**Acceptance:** Manager opens spotlight composer, selects recipient from workspace directory, writes a message, optionally uploads a hero image, attaches points, selects company values, and publishes. The spotlight appears pinned to the top of the feed.

### US-02: Admin creates a company-wide spotlight
As a **workspace admin**, I want to spotlight a cross-functional team for shipping a major project, so that the entire company sees leadership-endorsed recognition.

**Acceptance:** Admin selects multiple recipients, writes the message, uploads a hero image, and publishes. All recipients are tagged on the card and each receives the configured points amount.

### US-03: Admin schedules a spotlight for a future date
As a **workspace admin**, I want to schedule a Spotlight for next Monday 9 AM so it lands at the start of the work week when visibility is highest.

**Acceptance:** Admin fills in the composer, sets a `scheduledAt` timestamp, and saves. The spotlight is persisted with `status: 'scheduled'` and does not appear in the feed until the scheduled time. A cron job or server-side scheduler publishes it at the designated time.

### US-04: Manager's spotlight goes through admin approval
As a **workspace admin** who has enabled the approval workflow, I want manager-created spotlights to require my approval before they go live, so I can ensure messaging is appropriate and point allocations are within budget.

**Acceptance:** Manager creates a spotlight. Its status is set to `pending_approval`. The admin receives a notification. The spotlight appears in the admin's approval queue. Admin can approve (publishes immediately or at scheduled time) or reject (with an optional reason sent to the manager).

### US-05: Members engage with a spotlight in the feed
As a **workspace member**, I want to react to and comment on Spotlights with emoji reactions and text responses, so I can join in celebrating the recognized person/team.

**Acceptance:** The spotlight card in the feed shows reaction buttons and a comment/response section. Reactions and responses use the existing `nod_reactions` and `nod_responses` tables. Interaction counts are displayed on the card.

### US-06: Admin configures spotlight permissions and defaults
As a **workspace admin**, I want to configure who can create spotlights, whether approval is required, the default pin duration, and the spotlight points budget, so I maintain control over formal recognition.

**Acceptance:** Settings page includes a "Spotlight" section with toggles and inputs. Changes persist to `workspace_spotlight_settings` and take effect immediately.

### US-07: Admin reviews pending spotlights
As a **workspace admin**, I want a dedicated approval queue showing all pending spotlights, so I can efficiently review, approve, or reject them without hunting through the feed.

**Acceptance:** A "Pending Spotlights" section appears in the workspace dashboard or settings area. Each pending spotlight shows the creator, recipients, message preview, points, and approve/reject buttons.

### US-08: Team spotlight with multiple recipients
As a **manager**, I want to spotlight an entire project team (3-8 people) in a single post, so the recognition feels collective rather than siloed.

**Acceptance:** The composer allows selecting multiple recipients from the workspace directory. The card displays all recipient names/avatars. Points are distributed according to the workspace setting (split equally or each gets full amount).

### US-09: Spotlight with digital badge attachment
As a **workspace admin**, I want to attach a digital badge (e.g. "Innovation Champion") to a spotlight, so the recipient earns a visible, collectible recognition mark on their profile.

**Acceptance:** The composer shows a badge selector (badges defined in the workspace badge catalog, see doc 04). The selected badge ID is stored with the spotlight. Upon publishing, the badge is awarded to all recipients. The spotlight card displays the badge icon.

### US-10: Spotlight auto-unpins after duration expires
As a **system**, I want spotlights to automatically unpin from the top of the feed after the configured duration (e.g. 3 days), so the feed stays fresh and new spotlights get visibility.

**Acceptance:** A cron job checks for spotlights whose `pinnedUntil` timestamp has passed and sets `pinnedUntil` to null. The spotlight then appears in normal chronological order.

### US-11: Recipient views their spotlight history
As a **workspace member** who has been spotlighted, I want to see all spotlights I've received on my profile or recognition history, so I have a record of formal recognition from leadership.

**Acceptance:** The member's profile page shows a "Spotlights" section listing all spotlights where they are a recipient, sorted by date.

### US-12: Admin views spotlight analytics
As a **workspace admin**, I want to see how many spotlights were created this month, which managers are using them, and which departments are receiving them, so I can identify recognition gaps.

**Acceptance:** The analytics dashboard includes a "Spotlights" section with counts, creator breakdown, department breakdown, and trend over time.

---

## 3. Database Schema Changes

### 3.1 New enum value: `postType` on nods

This column is introduced in `01-peer-recognition.md`. The spotlight feature uses `postType = 'spotlight'`.

For reference, the full enum (defined in doc 01):

```typescript
// src/lib/db/schema/enums.ts
export const postTypeEnum = pgEnum('post_type', [
  'peer_recognition',
  'spotlight',
  'milestone',
  'nomination_winner',
  'incentive_completion',
])
```

### 3.2 New enum: `spotlight_approval_status`

```typescript
// src/lib/db/schema/enums.ts
export const spotlightApprovalStatusEnum = pgEnum('spotlight_approval_status', [
  'not_required',
  'pending',
  'approved',
  'rejected',
])
```

### 3.3 New columns on `nods` table

Rather than a separate spotlights table, we extend `nods` with nullable columns that are only populated when `postType = 'spotlight'`. This keeps the feed query simple (one table scan) and leverages existing infrastructure (reactions, responses, value tags, recipients).

```typescript
// src/lib/db/schema/nods.ts — additions to the existing nods table

import { postTypeEnum, spotlightApprovalStatusEnum } from './enums'
// ... existing imports ...

export const nods = pgTable(
  'nods',
  {
    // ── Existing columns (unchanged) ─────────────────────────────────────
    id: uuid().primaryKey().defaultRandom(),
    senderId: uuid('sender_id').references(() => users.id),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id, {
      onDelete: 'cascade',
    }),
    workspaceId: uuid('workspace_id').references(() => workspaces.id),
    status: nodStatusEnum().default('draft'),
    nodType: nodTypeEnum('nod_type').default('individual'),
    messageBody: text('message_body').notNull(),
    summary: varchar({ length: 150 }),
    slug: varchar({ length: 200 }).unique(),
    audioUrl: varchar('audio_url', { length: 500 }),
    audioDurationSecs: integer('audio_duration_secs'),
    customization: jsonb().notNull().default({}),
    isCoverCard: boolean('is_cover_card').default(false),
    scheduledAt: timestamp('scheduled_at'),
    publishedAt: timestamp('published_at'),
    hiddenFromWall: boolean('hidden_from_wall').default(false),
    featuredOnWall: boolean('featured_on_wall').default(false),
    archivedAt: timestamp('archived_at'),
    searchVector: tsvector('search_vector'),
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),

    // ── New columns (doc 01: postType) ───────────────────────────────────
    postType: postTypeEnum('post_type'),
    // null for legacy nods; 'spotlight' for this feature

    // ── New columns (this doc: spotlight-specific) ───────────────────────
    heroImageUrl: varchar('hero_image_url', { length: 500 }),
    // URL of the uploaded hero/banner image (stored in R2)

    pinnedUntil: timestamp('pinned_until'),
    // Feed sorts pinned spotlights above chronological posts.
    // null = not pinned (or pin expired). Cron job clears expired pins.

    approvalStatus: spotlightApprovalStatusEnum('approval_status'),
    // null for non-spotlight nods. Workflow:
    //   'not_required' — admin-created or approval disabled
    //   'pending'      — manager-created, awaiting admin review
    //   'approved'     — admin approved
    //   'rejected'     — admin rejected

    approvedByMemberId: uuid('approved_by_member_id').references(
      () => workspaceMembers.id
    ),
    // The workspace_member who approved/rejected. null if not_required.

    approvalNote: text('approval_note'),
    // Optional note from approver (especially on rejection).

    approvalDecidedAt: timestamp('approval_decided_at'),
    // Timestamp of approve/reject action.

    spotlightBadgeId: uuid('spotlight_badge_id'),
    // FK to a future badges table (doc 04). Nullable. When set, the badge
    // is awarded to all recipients upon publish. No FK constraint added now
    // because the badges table doesn't exist yet — doc 04 will add the FK.

    pointsPerRecipient: integer('points_per_recipient'),
    // The points each recipient receives. Stored denormalized for display
    // and audit. Actual balance changes go through pointsTransactions.

    pointsDistributionMode: varchar('points_distribution_mode', { length: 20 }),
    // 'each' — every recipient gets pointsPerRecipient
    // 'split' — pointsPerRecipient is divided equally among recipients
    // Only meaningful when there are multiple recipients.
  },
  (t) => [
    // ── Existing indexes (unchanged) ─────────────────────────────────────
    index('idx_nods_sender_id').on(t.senderId),
    index('idx_nods_group_nod_id').on(t.groupNodId),
    index('idx_nods_workspace_id').on(t.workspaceId),
    index('idx_nods_status').on(t.status),
    index('idx_nods_nod_type').on(t.nodType),
    index('idx_nods_published_at').on(t.publishedAt),
    index('idx_nods_featured_on_wall').on(t.featuredOnWall),
    index('idx_nods_hidden_from_wall').on(t.hiddenFromWall),
    index('idx_nods_slug').on(t.slug),

    // ── New indexes ──────────────────────────────────────────────────────
    index('idx_nods_post_type').on(t.postType),
    index('idx_nods_pinned_until').on(t.pinnedUntil),
    index('idx_nods_approval_status').on(t.approvalStatus),
  ],
)
```

### 3.4 New table: `workspace_spotlight_settings`

Per-workspace configuration for the Spotlight feature.

```typescript
// src/lib/db/schema/teams.ts (or a new file, depending on file size preference)

export const workspaceSpotlightSettings = pgTable(
  'workspace_spotlight_settings',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .unique()
      .references(() => workspaces.id, { onDelete: 'cascade' }),

    managersCanCreate: boolean('managers_can_create').default(true),
    // If false, only workspace_admin can create spotlights.

    requireApproval: boolean('require_approval').default(false),
    // If true, manager-created spotlights need admin approval.
    // Admin-created spotlights never require approval.

    defaultPinDurationHours: integer('default_pin_duration_hours').default(72),
    // Default: 3 days (72 hours). Options: 24, 72, 168 (1 week).

    maxPointsPerSpotlight: integer('max_points_per_spotlight').default(1000),
    // Upper limit on points a single spotlight can award per recipient.

    monthlySpotlightBudget: integer('monthly_spotlight_budget'),
    // Optional cap on total spotlight points per month across the workspace.
    // null = unlimited (workspace-wide monthly allowance applies instead).

    monthlySpotlightBudgetUsed: integer('monthly_spotlight_budget_used').default(0),
    // Tracks how many points have been spent on spotlights this period.

    budgetPeriodStart: timestamp('budget_period_start'),
    // Start of the current budget period. Reset monthly by cron.

    defaultDistributionMode: varchar('default_distribution_mode', { length: 20 })
      .default('each'),
    // 'each' or 'split'. Default for multi-recipient spotlights.

    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_spotlight_settings_workspace').on(t.workspaceId),
  ],
)
```

### 3.5 New notification types

Add to the existing `notificationTypeEnum` in `src/lib/db/schema/enums.ts`:

```typescript
export const notificationTypeEnum = pgEnum('notification_type', [
  // ... existing values ...
  'spotlight_received',       // Recipient was spotlighted
  'spotlight_pending',        // Admin: a spotlight needs approval
  'spotlight_approved',       // Manager: your spotlight was approved
  'spotlight_rejected',       // Manager: your spotlight was rejected
  'spotlight_published',      // All members: a new spotlight was posted
])
```

### 3.6 New `pointsTxType` values

Add to the existing `pointsTxTypeEnum`:

```typescript
// Add these values:
'spotlight_given'     // Points deducted from workspace spotlight budget
'spotlight_received'  // Points credited to recipient's redeemable balance
```

### 3.7 Entity-Relationship Summary

```
workspace_spotlight_settings 1──1 workspaces
                                    │
                                    │ 1──* nods (where postType = 'spotlight')
                                    │        │
                                    │        ├── 1──* nod_recipients (multi-recipient)
                                    │        ├── 1──* nod_value_tags
                                    │        ├── 1──* nod_reactions
                                    │        ├── 1──* nod_responses
                                    │        └── *──1 workspace_members (approvedByMemberId)
                                    │
                                    └── badges (doc 04, FK from nods.spotlightBadgeId)
```

### 3.8 Migration SQL (informational)

```sql
-- Enum types (if not already created by doc 01)
CREATE TYPE post_type AS ENUM (
  'peer_recognition', 'spotlight', 'milestone',
  'nomination_winner', 'incentive_completion'
);

CREATE TYPE spotlight_approval_status AS ENUM (
  'not_required', 'pending', 'approved', 'rejected'
);

-- Add columns to nods
ALTER TABLE nods ADD COLUMN post_type post_type;
ALTER TABLE nods ADD COLUMN hero_image_url VARCHAR(500);
ALTER TABLE nods ADD COLUMN pinned_until TIMESTAMP;
ALTER TABLE nods ADD COLUMN approval_status spotlight_approval_status;
ALTER TABLE nods ADD COLUMN approved_by_member_id UUID
  REFERENCES workspace_members(id);
ALTER TABLE nods ADD COLUMN approval_note TEXT;
ALTER TABLE nods ADD COLUMN approval_decided_at TIMESTAMP;
ALTER TABLE nods ADD COLUMN spotlight_badge_id UUID;
ALTER TABLE nods ADD COLUMN points_per_recipient INTEGER;
ALTER TABLE nods ADD COLUMN points_distribution_mode VARCHAR(20);

-- Indexes
CREATE INDEX idx_nods_post_type ON nods(post_type);
CREATE INDEX idx_nods_pinned_until ON nods(pinned_until);
CREATE INDEX idx_nods_approval_status ON nods(approval_status);

-- Settings table
CREATE TABLE workspace_spotlight_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id UUID NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
  managers_can_create BOOLEAN DEFAULT true,
  require_approval BOOLEAN DEFAULT false,
  default_pin_duration_hours INTEGER DEFAULT 72,
  max_points_per_spotlight INTEGER DEFAULT 1000,
  monthly_spotlight_budget INTEGER,
  monthly_spotlight_budget_used INTEGER DEFAULT 0,
  budget_period_start TIMESTAMP,
  default_distribution_mode VARCHAR(20) DEFAULT 'each',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);
CREATE INDEX idx_spotlight_settings_workspace
  ON workspace_spotlight_settings(workspace_id);

-- New notification types
ALTER TYPE notification_type ADD VALUE 'spotlight_received';
ALTER TYPE notification_type ADD VALUE 'spotlight_pending';
ALTER TYPE notification_type ADD VALUE 'spotlight_approved';
ALTER TYPE notification_type ADD VALUE 'spotlight_rejected';
ALTER TYPE notification_type ADD VALUE 'spotlight_published';

-- New points_tx_type values
ALTER TYPE points_tx_type ADD VALUE 'spotlight_given';
ALTER TYPE points_tx_type ADD VALUE 'spotlight_received';
```

---

## 4. Server Functions

File: `src/lib/workspace-spotlight.functions.ts`

All functions use the existing auth helpers from `src/lib/workspace-auth.ts`:
- `requireWorkspaceMember(slug)` — returns `{ session, workspace, member }`
- `requireWorkspaceAdmin(slug)` — same, but throws if role !== `workspace_admin`
- `requireWorkspaceManager(slug)` — same, but throws if role is `member`

### 4.1 Zod Schemas

```typescript
import { z } from 'zod/v4'

const spotlightBaseSchema = z.object({
  slug: z.string(), // workspace slug
  messageBody: z.string().min(1).max(30000),
  summary: z.string().max(150).optional(),
  recipientUserIds: z.array(z.string().uuid()).min(1).max(20),
  valueIds: z.array(z.string().uuid()).max(5).optional(),
  heroImageUrl: z.string().url().max(500).optional(),
  badgeId: z.string().uuid().optional(),
  pointsPerRecipient: z.number().int().min(0).max(100000).optional(),
  pointsDistributionMode: z.enum(['each', 'split']).optional(),
  customization: z.record(z.unknown()).optional(),
})

const createSpotlightSchema = spotlightBaseSchema.extend({
  scheduledAt: z.string().datetime().optional(),
  // ISO 8601. If provided, spotlight is scheduled; otherwise published immediately.
  pinDurationHours: z.number().int().min(0).max(168).optional(),
  // Override workspace default. 0 = no pin.
})

const updateSpotlightSchema = spotlightBaseSchema.partial().extend({
  slug: z.string(),
  spotlightId: z.string().uuid(),
})

const spotlightIdSchema = z.object({
  slug: z.string(),
  spotlightId: z.string().uuid(),
})

const approvalActionSchema = z.object({
  slug: z.string(),
  spotlightId: z.string().uuid(),
  action: z.enum(['approve', 'reject']),
  note: z.string().max(500).optional(),
})

const pinSchema = z.object({
  slug: z.string(),
  spotlightId: z.string().uuid(),
  durationHours: z.number().int().min(1).max(168),
})

const settingsSchema = z.object({
  slug: z.string(),
  managersCanCreate: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  defaultPinDurationHours: z.number().int().min(0).max(168).optional(),
  maxPointsPerSpotlight: z.number().int().min(0).max(100000).optional(),
  monthlySpotlightBudget: z.number().int().min(0).nullable().optional(),
  defaultDistributionMode: z.enum(['each', 'split']).optional(),
})

const listSchema = z.object({
  slug: z.string(),
  status: z.enum(['pending_approval', 'published', 'scheduled', 'draft', 'rejected']).optional(),
  limit: z.number().int().min(1).max(50).optional(),
  offset: z.number().int().min(0).optional(),
})
```

### 4.2 `createSpotlight`

```typescript
export const createSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createSpotlightSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceManager(data.slug)

    // ── Permission check ─────────────────────────────────────────────────
    const settings = await getOrCreateSettings(workspace.id)

    if (member.role === 'manager' && !settings.managersCanCreate) {
      throw new Error('Managers are not permitted to create spotlights in this workspace')
    }

    // ── Validate recipients ──────────────────────────────────────────────
    const recipients = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        userName: users.name,
        userDisplayName: users.displayName,
        userEmail: users.email,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          inArray(workspaceMembers.userId, data.recipientUserIds),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    if (recipients.length === 0) {
      throw new Error('No valid recipients found')
    }

    if (recipients.some((r) => r.userId === session.user.id)) {
      throw new Error('Cannot spotlight yourself')
    }

    // ── Points validation ────────────────────────────────────────────────
    const pts = data.pointsPerRecipient ?? 0
    if (pts > 0) {
      if (pts > (settings.maxPointsPerSpotlight ?? Infinity)) {
        throw new Error(`Points per recipient exceeds maximum of ${settings.maxPointsPerSpotlight}`)
      }
      const distributionMode = data.pointsDistributionMode ?? settings.defaultDistributionMode ?? 'each'
      const totalPoints = distributionMode === 'each'
        ? pts * recipients.length
        : pts
      // Check spotlight budget
      if (settings.monthlySpotlightBudget !== null) {
        const remaining = (settings.monthlySpotlightBudget ?? 0)
          - (settings.monthlySpotlightBudgetUsed ?? 0)
        if (totalPoints > remaining) {
          throw new Error(`Insufficient spotlight budget. Remaining: ${remaining} points`)
        }
      }
    }

    // ── Determine status ─────────────────────────────────────────────────
    const needsApproval = settings.requireApproval && member.role === 'manager'
    const isScheduled = !!data.scheduledAt

    let status: 'draft' | 'scheduled' | 'published' | 'pending_approval'
    let approvalStatus: 'not_required' | 'pending'

    if (needsApproval) {
      status = 'draft' // stays in draft until approved
      approvalStatus = 'pending'
    } else if (isScheduled) {
      status = 'scheduled'
      approvalStatus = 'not_required'
    } else {
      status = 'published'
      approvalStatus = 'not_required'
    }

    // ── Pin duration ─────────────────────────────────────────────────────
    const pinHours = data.pinDurationHours ?? settings.defaultPinDurationHours ?? 72
    const publishTime = isScheduled ? new Date(data.scheduledAt!) : new Date()
    const pinnedUntil = pinHours > 0
      ? new Date(publishTime.getTime() + pinHours * 60 * 60 * 1000)
      : null

    // ── Insert ───────────────────────────────────────────────────────────
    const now = new Date()
    const slug = generateSlug(data.summary || data.messageBody.replace(/<[^>]*>/g, '').trim())
    const distributionMode = data.pointsDistributionMode
      ?? settings.defaultDistributionMode ?? 'each'

    const nodId = await db.transaction(async (tx) => {
      const [nod] = await tx
        .insert(nods)
        .values({
          senderId: session.user.id,
          workspaceId: workspace.id,
          status,
          nodType: recipients.length > 1 ? 'group' : 'individual',
          postType: 'spotlight',
          messageBody: data.messageBody,
          summary: data.summary || null,
          customization: data.customization ?? {},
          heroImageUrl: data.heroImageUrl ?? null,
          scheduledAt: isScheduled ? new Date(data.scheduledAt!) : null,
          publishedAt: status === 'published' ? now : null,
          pinnedUntil: status === 'published' ? pinnedUntil : null,
          approvalStatus,
          spotlightBadgeId: data.badgeId ?? null,
          pointsPerRecipient: pts > 0 ? pts : null,
          pointsDistributionMode: recipients.length > 1 ? distributionMode : null,
          slug,
          hiddenFromWall: false,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: nods.id })

      const id = nod!.id

      // Insert recipients
      await tx.insert(nodRecipients).values(
        recipients.map((r) => ({
          nodId: id,
          recipientName: r.userDisplayName || r.userName,
          email: r.userEmail,
          claimedByUserId: r.userId,
          sendPhysicalCopy: false,
        })),
      )

      // Insert value tags
      if (data.valueIds?.length) {
        const validValues = await tx
          .select({ id: workspaceValues.id })
          .from(workspaceValues)
          .where(
            and(
              inArray(workspaceValues.id, data.valueIds),
              eq(workspaceValues.workspaceId, workspace.id),
            ),
          )
        const validIds = new Set(validValues.map((v) => v.id))
        const filtered = data.valueIds.filter((vid) => validIds.has(vid))
        if (filtered.length > 0) {
          await tx.insert(nodValueTags).values(
            filtered.map((vid) => ({
              nodId: id,
              workspaceValueId: vid,
            })),
          )
        }
      }

      // Award points if publishing immediately (no approval needed)
      if (status === 'published' && pts > 0 && workspace.recognitionMode !== 'cash') {
        await awardSpotlightPoints(tx, {
          workspaceId: workspace.id,
          nodId: id,
          recipients,
          pointsPerRecipient: pts,
          distributionMode,
        })
        // Update spotlight budget usage
        if (settings.monthlySpotlightBudget !== null) {
          const totalPoints = distributionMode === 'each'
            ? pts * recipients.length : pts
          await tx
            .update(workspaceSpotlightSettings)
            .set({
              monthlySpotlightBudgetUsed: sql`${workspaceSpotlightSettings.monthlySpotlightBudgetUsed} + ${totalPoints}`,
              updatedAt: now,
            })
            .where(eq(workspaceSpotlightSettings.workspaceId, workspace.id))
        }
      }

      return id
    })

    // ── Notifications (fire-and-forget) ──────────────────────────────────
    if (status === 'published') {
      notifySpotlightPublished(workspace.id, nodId, recipients).catch(console.error)
    } else if (approvalStatus === 'pending') {
      notifySpotlightPendingApproval(workspace.id, nodId, session.user.id).catch(console.error)
    }

    return { spotlightId: nodId, slug, status, approvalStatus }
  })
```

### 4.3 `getSpotlightById`

```typescript
export const getSpotlightById = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [spotlight] = await db
      .select({
        // nod fields
        id: nods.id,
        senderId: nods.senderId,
        status: nods.status,
        postType: nods.postType,
        messageBody: nods.messageBody,
        summary: nods.summary,
        slug: nods.slug,
        customization: nods.customization,
        heroImageUrl: nods.heroImageUrl,
        pinnedUntil: nods.pinnedUntil,
        approvalStatus: nods.approvalStatus,
        approvalNote: nods.approvalNote,
        approvalDecidedAt: nods.approvalDecidedAt,
        spotlightBadgeId: nods.spotlightBadgeId,
        pointsPerRecipient: nods.pointsPerRecipient,
        pointsDistributionMode: nods.pointsDistributionMode,
        scheduledAt: nods.scheduledAt,
        publishedAt: nods.publishedAt,
        createdAt: nods.createdAt,
        // sender info
        senderName: users.name,
        senderDisplayName: users.displayName,
        senderImage: users.image,
      })
      .from(nods)
      .innerJoin(users, eq(users.id, nods.senderId))
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')

    // Draft/pending spotlights: only creator and admins can view
    if (
      spotlight.status !== 'published' &&
      spotlight.senderId !== member.userId &&
      member.role !== 'workspace_admin'
    ) {
      throw new Error('Spotlight not found')
    }

    // Fetch recipients
    const recipients = await db
      .select({
        id: nodRecipients.id,
        recipientName: nodRecipients.recipientName,
        userId: nodRecipients.claimedByUserId,
        userImage: users.image,
      })
      .from(nodRecipients)
      .leftJoin(users, eq(users.id, nodRecipients.claimedByUserId))
      .where(eq(nodRecipients.nodId, spotlight.id))

    // Fetch value tags
    const valueTags = await db
      .select({
        id: workspaceValues.id,
        name: workspaceValues.name,
        emoji: workspaceValues.emoji,
        color: workspaceValues.color,
      })
      .from(nodValueTags)
      .innerJoin(workspaceValues, eq(workspaceValues.id, nodValueTags.workspaceValueId))
      .where(eq(nodValueTags.nodId, spotlight.id))

    // Fetch reaction counts
    const reactions = await db
      .select({
        emoji: nodReactions.emoji,
        count: count(),
      })
      .from(nodReactions)
      .where(eq(nodReactions.nodId, spotlight.id))
      .groupBy(nodReactions.emoji)

    return { ...spotlight, recipients, valueTags, reactions }
  })
```

### 4.4 `updateSpotlight`

Only drafts and pending-approval spotlights can be edited. Only the creator can edit.

```typescript
export const updateSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateSpotlightSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const [existing] = await db
      .select({ id: nods.id, senderId: nods.senderId, status: nods.status })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!existing) throw new Error('Spotlight not found')
    if (existing.senderId !== session.user.id) throw new Error('Only the creator can edit')
    if (existing.status === 'published') throw new Error('Cannot edit a published spotlight')

    const updates: Partial<typeof nods.$inferInsert> = {
      updatedAt: new Date(),
    }

    if (data.messageBody !== undefined) updates.messageBody = data.messageBody
    if (data.summary !== undefined) updates.summary = data.summary
    if (data.heroImageUrl !== undefined) updates.heroImageUrl = data.heroImageUrl
    if (data.customization !== undefined) updates.customization = data.customization
    if (data.badgeId !== undefined) updates.spotlightBadgeId = data.badgeId
    if (data.pointsPerRecipient !== undefined) updates.pointsPerRecipient = data.pointsPerRecipient
    if (data.pointsDistributionMode !== undefined) {
      updates.pointsDistributionMode = data.pointsDistributionMode
    }

    await db.transaction(async (tx) => {
      await tx.update(nods).set(updates).where(eq(nods.id, data.spotlightId))

      // Update recipients if provided
      if (data.recipientUserIds) {
        const recipients = await tx
          .select({
            userId: workspaceMembers.userId,
            userName: users.name,
            userDisplayName: users.displayName,
            userEmail: users.email,
          })
          .from(workspaceMembers)
          .innerJoin(users, eq(users.id, workspaceMembers.userId))
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspace.id),
              inArray(workspaceMembers.userId, data.recipientUserIds),
              eq(workspaceMembers.status, 'active'),
            ),
          )

        await tx.delete(nodRecipients).where(eq(nodRecipients.nodId, data.spotlightId))
        if (recipients.length > 0) {
          await tx.insert(nodRecipients).values(
            recipients.map((r) => ({
              nodId: data.spotlightId,
              recipientName: r.userDisplayName || r.userName,
              email: r.userEmail,
              claimedByUserId: r.userId,
              sendPhysicalCopy: false,
            })),
          )
        }
      }

      // Update value tags if provided
      if (data.valueIds) {
        await tx.delete(nodValueTags).where(eq(nodValueTags.nodId, data.spotlightId))
        if (data.valueIds.length > 0) {
          const validValues = await tx
            .select({ id: workspaceValues.id })
            .from(workspaceValues)
            .where(
              and(
                inArray(workspaceValues.id, data.valueIds),
                eq(workspaceValues.workspaceId, workspace.id),
              ),
            )
          const validIds = validValues.map((v) => v.id)
          if (validIds.length > 0) {
            await tx.insert(nodValueTags).values(
              validIds.map((vid) => ({
                nodId: data.spotlightId,
                workspaceValueId: vid,
              })),
            )
          }
        }
      }
    })

    return { spotlightId: data.spotlightId }
  })
```

### 4.5 `publishSpotlight`

Manually publish a draft spotlight (no approval needed, or already approved).

```typescript
export const publishSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceManager(data.slug)

    const [spotlight] = await db
      .select()
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          eq(nods.senderId, session.user.id),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')
    if (spotlight.status === 'published') throw new Error('Already published')
    if (spotlight.approvalStatus === 'pending') {
      throw new Error('Spotlight is awaiting approval')
    }
    if (spotlight.approvalStatus === 'rejected') {
      throw new Error('Spotlight was rejected. Edit and resubmit for approval.')
    }

    const now = new Date()
    const settings = await getOrCreateSettings(workspace.id)
    const pinHours = settings.defaultPinDurationHours ?? 72
    const pinnedUntil = pinHours > 0
      ? new Date(now.getTime() + pinHours * 60 * 60 * 1000)
      : null

    await db.transaction(async (tx) => {
      await tx
        .update(nods)
        .set({
          status: 'published',
          publishedAt: now,
          pinnedUntil,
          updatedAt: now,
        })
        .where(eq(nods.id, data.spotlightId))

      // Award points
      const pts = spotlight.pointsPerRecipient ?? 0
      if (pts > 0 && workspace.recognitionMode !== 'cash') {
        const recipients = await tx
          .select({
            memberId: workspaceMembers.id,
            userId: workspaceMembers.userId,
          })
          .from(nodRecipients)
          .innerJoin(
            workspaceMembers,
            and(
              eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
              eq(workspaceMembers.workspaceId, workspace.id),
            ),
          )
          .where(eq(nodRecipients.nodId, data.spotlightId))

        await awardSpotlightPoints(tx, {
          workspaceId: workspace.id,
          nodId: data.spotlightId,
          recipients: recipients.map((r) => ({ memberId: r.memberId, userId: r.userId })),
          pointsPerRecipient: pts,
          distributionMode: spotlight.pointsDistributionMode ?? 'each',
        })
      }
    })

    // Notify
    const recipients = await db
      .select({ userId: nodRecipients.claimedByUserId })
      .from(nodRecipients)
      .where(eq(nodRecipients.nodId, data.spotlightId))

    notifySpotlightPublished(workspace.id, data.spotlightId, recipients).catch(console.error)

    return { spotlightId: data.spotlightId, status: 'published' }
  })
```

### 4.6 `scheduleSpotlight`

```typescript
const scheduleSchema = z.object({
  slug: z.string(),
  spotlightId: z.string().uuid(),
  scheduledAt: z.string().datetime(),
})

export const scheduleSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => scheduleSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const scheduledDate = new Date(data.scheduledAt)
    if (scheduledDate <= new Date()) {
      throw new Error('Scheduled date must be in the future')
    }

    const [spotlight] = await db
      .select({ id: nods.id, senderId: nods.senderId, status: nods.status })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          eq(nods.senderId, session.user.id),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')
    if (spotlight.status === 'published') throw new Error('Cannot schedule a published spotlight')

    await db
      .update(nods)
      .set({
        status: 'scheduled',
        scheduledAt: scheduledDate,
        updatedAt: new Date(),
      })
      .where(eq(nods.id, data.spotlightId))

    return { spotlightId: data.spotlightId, status: 'scheduled', scheduledAt: data.scheduledAt }
  })
```

### 4.7 `approveSpotlight` / `rejectSpotlight`

```typescript
export const handleSpotlightApproval = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => approvalActionSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceAdmin(data.slug)

    const [spotlight] = await db
      .select()
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          eq(nods.approvalStatus, 'pending'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Pending spotlight not found')

    const now = new Date()

    if (data.action === 'approve') {
      const isScheduled = spotlight.scheduledAt && spotlight.scheduledAt > now
      const settings = await getOrCreateSettings(workspace.id)
      const pinHours = settings.defaultPinDurationHours ?? 72
      const publishTime = isScheduled ? spotlight.scheduledAt! : now
      const pinnedUntil = pinHours > 0
        ? new Date(publishTime.getTime() + pinHours * 60 * 60 * 1000)
        : null

      await db.transaction(async (tx) => {
        await tx
          .update(nods)
          .set({
            status: isScheduled ? 'scheduled' : 'published',
            approvalStatus: 'approved',
            approvedByMemberId: member.id,
            approvalNote: data.note ?? null,
            approvalDecidedAt: now,
            publishedAt: isScheduled ? null : now,
            pinnedUntil: isScheduled ? null : pinnedUntil,
            updatedAt: now,
          })
          .where(eq(nods.id, data.spotlightId))

        // Award points if publishing immediately
        if (!isScheduled) {
          const pts = spotlight.pointsPerRecipient ?? 0
          if (pts > 0 && workspace.recognitionMode !== 'cash') {
            const recipients = await tx
              .select({ memberId: workspaceMembers.id, userId: workspaceMembers.userId })
              .from(nodRecipients)
              .innerJoin(
                workspaceMembers,
                and(
                  eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
                  eq(workspaceMembers.workspaceId, workspace.id),
                ),
              )
              .where(eq(nodRecipients.nodId, data.spotlightId))

            await awardSpotlightPoints(tx, {
              workspaceId: workspace.id,
              nodId: data.spotlightId,
              recipients,
              pointsPerRecipient: pts,
              distributionMode: spotlight.pointsDistributionMode ?? 'each',
            })
          }
        }
      })

      // Notify creator that spotlight was approved
      notifySpotlightApproved(spotlight.senderId!, data.spotlightId).catch(console.error)

      // If published immediately, notify workspace
      if (!isScheduled) {
        const recipients = await db
          .select({ userId: nodRecipients.claimedByUserId })
          .from(nodRecipients)
          .where(eq(nodRecipients.nodId, data.spotlightId))
        notifySpotlightPublished(workspace.id, data.spotlightId, recipients).catch(console.error)
      }
    } else {
      // Reject
      await db
        .update(nods)
        .set({
          approvalStatus: 'rejected',
          approvedByMemberId: member.id,
          approvalNote: data.note ?? null,
          approvalDecidedAt: now,
          updatedAt: now,
        })
        .where(eq(nods.id, data.spotlightId))

      notifySpotlightRejected(spotlight.senderId!, data.spotlightId, data.note).catch(
        console.error,
      )
    }

    return { spotlightId: data.spotlightId, action: data.action }
  })
```

### 4.8 `getPendingSpotlights`

```typescript
export const getPendingSpotlights = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const spotlights = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        senderName: users.name,
        senderDisplayName: users.displayName,
        messageBody: nods.messageBody,
        summary: nods.summary,
        heroImageUrl: nods.heroImageUrl,
        pointsPerRecipient: nods.pointsPerRecipient,
        pointsDistributionMode: nods.pointsDistributionMode,
        scheduledAt: nods.scheduledAt,
        createdAt: nods.createdAt,
      })
      .from(nods)
      .innerJoin(users, eq(users.id, nods.senderId))
      .where(
        and(
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          eq(nods.approvalStatus, 'pending'),
          isNull(nods.deletedAt),
        ),
      )
      .orderBy(desc(nods.createdAt))

    // Fetch recipients for each spotlight
    const spotlightIds = spotlights.map((s) => s.id)
    const allRecipients = spotlightIds.length > 0
      ? await db
          .select({
            nodId: nodRecipients.nodId,
            recipientName: nodRecipients.recipientName,
            userId: nodRecipients.claimedByUserId,
          })
          .from(nodRecipients)
          .where(inArray(nodRecipients.nodId, spotlightIds))
      : []

    const recipientsByNod = new Map<string, typeof allRecipients>()
    for (const r of allRecipients) {
      const list = recipientsByNod.get(r.nodId!) ?? []
      list.push(r)
      recipientsByNod.set(r.nodId!, list)
    }

    return spotlights.map((s) => ({
      ...s,
      recipients: recipientsByNod.get(s.id) ?? [],
    }))
  })
```

### 4.9 `pinSpotlight` / `unpinSpotlight`

```typescript
export const pinSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => pinSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const now = new Date()
    const pinnedUntil = new Date(now.getTime() + data.durationHours * 60 * 60 * 1000)

    const result = await db
      .update(nods)
      .set({ pinnedUntil, updatedAt: now })
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
        ),
      )
      .returning({ id: nods.id })

    if (result.length === 0) throw new Error('Published spotlight not found')

    return { spotlightId: data.spotlightId, pinnedUntil: pinnedUntil.toISOString() }
  })

export const unpinSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    await db
      .update(nods)
      .set({ pinnedUntil: null, updatedAt: new Date() })
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )

    return { spotlightId: data.spotlightId }
  })
```

### 4.10 `deleteSpotlight`

Soft delete. Only the creator or an admin can delete.

```typescript
export const deleteSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceManager(data.slug)

    const [spotlight] = await db
      .select({ id: nods.id, senderId: nods.senderId })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')
    if (spotlight.senderId !== session.user.id && member.role !== 'workspace_admin') {
      throw new Error('Only the creator or an admin can delete a spotlight')
    }

    await db
      .update(nods)
      .set({ deletedAt: new Date(), status: 'deleted', pinnedUntil: null })
      .where(eq(nods.id, data.spotlightId))

    return { spotlightId: data.spotlightId, deleted: true }
  })
```

### 4.11 `getSpotlightSettings` / `updateSpotlightSettings`

```typescript
export const getSpotlightSettings = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)
    return getOrCreateSettings(workspace.id)
  })

export const updateSpotlightSettings = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => settingsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)
    const { slug: _, ...updates } = data

    await db
      .insert(workspaceSpotlightSettings)
      .values({
        workspaceId: workspace.id,
        ...updates,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: workspaceSpotlightSettings.workspaceId,
        set: { ...updates, updatedAt: new Date() },
      })

    return getOrCreateSettings(workspace.id)
  })
```

### 4.12 Internal helpers

```typescript
// ── getOrCreateSettings ──────────────────────────────────────────────────

async function getOrCreateSettings(workspaceId: string) {
  const [existing] = await db
    .select()
    .from(workspaceSpotlightSettings)
    .where(eq(workspaceSpotlightSettings.workspaceId, workspaceId))
    .limit(1)

  if (existing) return existing

  const [created] = await db
    .insert(workspaceSpotlightSettings)
    .values({ workspaceId })
    .onConflictDoNothing()
    .returning()

  // Race condition: another request may have inserted. Re-read.
  if (!created) {
    const [row] = await db
      .select()
      .from(workspaceSpotlightSettings)
      .where(eq(workspaceSpotlightSettings.workspaceId, workspaceId))
      .limit(1)
    return row!
  }

  return created
}

// ── awardSpotlightPoints ─────────────────────────────────────────────────

async function awardSpotlightPoints(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  opts: {
    workspaceId: string
    nodId: string
    recipients: Array<{ memberId: string; userId: string }>
    pointsPerRecipient: number
    distributionMode: string
  },
) {
  const { workspaceId, nodId, recipients, pointsPerRecipient, distributionMode } = opts
  const perPerson = distributionMode === 'split'
    ? Math.floor(pointsPerRecipient / recipients.length)
    : pointsPerRecipient

  for (const r of recipients) {
    if (perPerson <= 0) continue
    await tx.insert(pointsTransactions).values({
      workspaceId,
      memberId: r.memberId,
      balanceType: 'redeemable',
      type: 'spotlight_received', // new enum value
      points: perPerson,
      nodId,
    })
    await tx
      .update(workspaceMembers)
      .set({
        pointsRedeemableBalance: sql`${workspaceMembers.pointsRedeemableBalance} + ${perPerson}`,
        pointsEarnedLifetime: sql`${workspaceMembers.pointsEarnedLifetime} + ${perPerson}`,
        updatedAt: new Date(),
      })
      .where(eq(workspaceMembers.id, r.memberId))
  }
}
```

### 4.13 Cron / Scheduled Jobs

Two cron jobs are needed (add to the existing cron infrastructure):

**1. Publish scheduled spotlights** (runs every minute):

```typescript
// In the existing cron/scheduler file
export async function publishScheduledSpotlights() {
  const now = new Date()

  const due = await db
    .select()
    .from(nods)
    .where(
      and(
        eq(nods.postType, 'spotlight'),
        eq(nods.status, 'scheduled'),
        sql`${nods.scheduledAt} <= ${now}`,
        isNull(nods.deletedAt),
      ),
    )

  for (const spotlight of due) {
    const settings = await getOrCreateSettings(spotlight.workspaceId!)
    const pinHours = settings.defaultPinDurationHours ?? 72
    const pinnedUntil = pinHours > 0
      ? new Date(now.getTime() + pinHours * 60 * 60 * 1000)
      : null

    await db.transaction(async (tx) => {
      await tx
        .update(nods)
        .set({
          status: 'published',
          publishedAt: now,
          pinnedUntil,
          updatedAt: now,
        })
        .where(eq(nods.id, spotlight.id))

      // Award points
      const pts = spotlight.pointsPerRecipient ?? 0
      if (pts > 0) {
        const recipients = await tx
          .select({ memberId: workspaceMembers.id, userId: workspaceMembers.userId })
          .from(nodRecipients)
          .innerJoin(
            workspaceMembers,
            and(
              eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
              eq(workspaceMembers.workspaceId, spotlight.workspaceId!),
            ),
          )
          .where(eq(nodRecipients.nodId, spotlight.id))

        await awardSpotlightPoints(tx, {
          workspaceId: spotlight.workspaceId!,
          nodId: spotlight.id,
          recipients,
          pointsPerRecipient: pts,
          distributionMode: spotlight.pointsDistributionMode ?? 'each',
        })
      }
    })

    // Notify
    const recipients = await db
      .select({ userId: nodRecipients.claimedByUserId })
      .from(nodRecipients)
      .where(eq(nodRecipients.nodId, spotlight.id))

    notifySpotlightPublished(spotlight.workspaceId!, spotlight.id, recipients).catch(console.error)
  }
}
```

**2. Unpin expired spotlights** (runs hourly):

```typescript
export async function unpinExpiredSpotlights() {
  const now = new Date()
  await db
    .update(nods)
    .set({ pinnedUntil: null, updatedAt: now })
    .where(
      and(
        eq(nods.postType, 'spotlight'),
        sql`${nods.pinnedUntil} IS NOT NULL AND ${nods.pinnedUntil} <= ${now}`,
      ),
    )
}
```

**3. Reset monthly spotlight budget** (runs on first of each month):

```typescript
export async function resetSpotlightBudgets() {
  await db
    .update(workspaceSpotlightSettings)
    .set({
      monthlySpotlightBudgetUsed: 0,
      budgetPeriodStart: new Date(),
      updatedAt: new Date(),
    })
    .where(sql`${workspaceSpotlightSettings.monthlySpotlightBudget} IS NOT NULL`)
}
```

---

## 5. UI/UX Flow

### 5.1 Spotlight Composer

**Route:** `src/routes/_protected/workspace.$slug/spotlights.new.tsx`

The spotlight composer is a richer version of the P2P nod composer. It opens as a full page (not a modal) because of the additional fields.

**Layout (top to bottom):**

1. **Header**: "Create Spotlight" heading with workspace breadcrumb.
2. **Recipients selector**: Multi-select autocomplete searching the workspace member directory. Shows selected members as avatar chips.
3. **Hero image upload**: Drag-and-drop or click-to-upload area. Accepts JPEG/PNG/WebP, max 5 MB. Image is resized to 1200x630 (16:9 aspect) and converted to WebP via Sharp (same pipeline as existing upload.functions.ts). Preview shown after upload.
4. **Message body**: Rich text editor (same TipTap instance as P2P composer). Supports bold, italic, lists, mentions.
5. **Company values**: Checkbox pills for the workspace's defined values (max 5).
6. **Points**: Number input for points per recipient. Shows workspace spotlight budget remaining. Distribution mode toggle (Each/Split) when multiple recipients are selected.
7. **Badge attachment**: Optional dropdown to select a badge from the workspace catalog. Shows badge icon and name.
8. **Pin duration**: Dropdown: "1 day", "3 days", "1 week", "No pin". Defaults to workspace setting.
9. **Schedule**: Optional date/time picker. If set, shows "Schedule" button instead of "Publish".
10. **Actions**: Primary button "Publish Spotlight" (or "Schedule" or "Submit for Approval" depending on context). Secondary button "Save Draft".

**State machine for the primary button label:**

| Condition | Button label |
|---|---|
| Approval required (manager creating) | "Submit for Approval" |
| Schedule date set | "Schedule Spotlight" |
| Neither | "Publish Spotlight" |

### 5.2 Spotlight Card in the Feed

The spotlight card is visually distinct from P2P nods in the unified feed at `workspace.$slug/wall.tsx`.

**Visual differences:**

- **Width**: Spans the full feed column width (P2P cards may be narrower).
- **Hero image**: Displayed as a banner at the top of the card (aspect ratio 16:9, `object-cover`, rounded top corners).
- **Badge**: "Spotlight" badge in the top-right corner of the card — a small label with a star icon and coral background (`#c2553a`).
- **Pinned indicator**: If pinned, shows a pin icon and "Pinned" label at the top-left.
- **Sender label**: Shows "Posted by [Manager/Admin Name]" with their avatar, plus their role badge (Manager/Admin).
- **Recipients section**: Displays all recipient avatars in a row. If > 5, shows "+N more". Each name is clickable to their profile.
- **Value tags**: Displayed as colored pills below the message.
- **Points callout**: If points were awarded, shows a callout like "[star] 100 pts each" or "[star] 500 pts split among 5 people".
- **Badge display**: If a digital badge was attached, shows the badge icon and name in a distinct section.
- **Interactions**: Reaction bar and comment section, identical to P2P cards (reuses existing components).

**Card component**: `src/components/workspace/spotlight-card.tsx`

```
+---------------------------------------------------------------+
| [pin icon] Pinned                       [star] SPOTLIGHT       |
+---------------------------------------------------------------+
|                                                                |
|   [=========== HERO IMAGE (16:9) =============]               |
|                                                                |
| [avatar] Posted by Sarah Chen, Manager                         |
|                                                                |
| [message body - rich text]                                     |
|                                                                |
| Recognizing: [avatar] John [avatar] Maria [avatar] + 2 more   |
|                                                                |
| [Innovation] [Teamwork]                 [star] 200 pts each    |
|                                                                |
| [badge-icon] Awarded badge: Innovation Champion                |
|                                                                |
| [heart 12] [clap 8] [fire 5]           [comment icon] 3       |
+---------------------------------------------------------------+
```

### 5.3 Feed Query Modification

The feed query at `workspace.$slug/wall.tsx` must be updated to:

1. Include spotlights (where `postType = 'spotlight'` and `status = 'published'`).
2. Sort pinned spotlights first: `ORDER BY (pinned_until > NOW()) DESC, published_at DESC`.
3. Return `postType` so the feed component can render the correct card variant.

```typescript
// In the feed query (workspace-nods.functions.ts or a new unified feed function)
const feedItems = await db
  .select({ /* ... */ })
  .from(nods)
  .where(
    and(
      eq(nods.workspaceId, workspace.id),
      eq(nods.status, 'published'),
      isNull(nods.deletedAt),
      // Include both P2P and spotlights
      or(
        isNull(nods.postType),          // legacy P2P nods
        eq(nods.postType, 'peer_recognition'),
        eq(nods.postType, 'spotlight'),
      ),
    ),
  )
  .orderBy(
    sql`CASE WHEN ${nods.pinnedUntil} > NOW() THEN 0 ELSE 1 END`,
    desc(nods.publishedAt),
  )
  .limit(limit)
  .offset(offset)
```

### 5.4 Approval Queue Page

**Route:** `src/routes/_protected/workspace.$slug/spotlights.pending.tsx`

Accessible to workspace admins only. Linked from the workspace dashboard ("N spotlights pending approval" badge) and from the settings page.

**Layout:**

- List of pending spotlight cards, each showing:
  - Creator name and avatar
  - Recipient names
  - Message preview (first 200 chars)
  - Points to be awarded
  - Hero image thumbnail (if any)
  - "Approve" button (green) and "Reject" button (red, opens a note input)
  - Created timestamp
- Empty state: "No pending spotlights"

### 5.5 Spotlight Detail View

**Route:** `src/routes/_protected/workspace.$slug/spotlights.$spotlightId.tsx`

A full-page view of a single spotlight. Similar to the existing `nods.$nodId.tsx` detail page but with the spotlight-specific fields (hero image, badge, multiple recipients, pin status).

Uses the `getSpotlightById` server function in the route loader.

### 5.6 Mobile Layout

- Hero image: Full-width, maintains 16:9 aspect ratio.
- Recipient avatars: Horizontal scroll if > 3.
- Composer: Hero image upload is a single button (not drag-and-drop). Fields stack vertically.
- Approval queue: Cards stack vertically, approve/reject as full-width buttons.

---

## 6. Points Integration

### 6.1 Points Source

Spotlight points come from the **workspace spotlight budget**, not from the sender's individual monthly allowance. This is a key distinction from P2P:

| | P2P Nod | Spotlight |
|---|---|---|
| Points source | Sender's `pointsAllowanceRemaining` | Workspace `monthlySpotlightBudget` |
| Who bears the cost | Individual member | Organization |
| Tracked in | `workspace_members.points_allowance_remaining` | `workspace_spotlight_settings.monthly_spotlight_budget_used` |

If `monthlySpotlightBudget` is null (unlimited), spotlight points are still tracked in `pointsTransactions` for audit but no budget check is performed.

### 6.2 Multi-Recipient Distribution

Two modes, configurable at the workspace level with per-spotlight override:

| Mode | Behavior | Example: 100 pts, 4 recipients |
|---|---|---|
| `each` | Every recipient gets the full amount | Each gets 100 pts (400 total) |
| `split` | Amount is divided equally | Each gets 25 pts (100 total) |

When `split` produces a non-integer, round down per person. Any remainder (due to rounding) is discarded. Example: 100 pts / 3 recipients = 33 pts each, 1 pt discarded.

### 6.3 Points Transaction Records

Each recipient gets their own `pointsTransactions` row with:
- `balanceType`: `redeemable`
- `type`: `spotlight_received`
- `points`: the per-person amount
- `nodId`: the spotlight's nod ID

No deduction from any individual member's allowance. The workspace-level budget decrement happens on `workspace_spotlight_settings.monthly_spotlight_budget_used`.

### 6.4 Cash Mode

If `workspace.recognitionMode = 'cash'`, spotlight points are not awarded. The spotlight is published without any point transactions. The points UI fields are hidden in the composer.

---

## 7. Notifications

### 7.1 Notification Matrix

| Event | Recipients | `notification_type` | Channel |
|---|---|---|---|
| Spotlight published | Each spotlight recipient | `spotlight_received` | In-app + email |
| Spotlight published | All workspace members (excluding recipients who get the above) | `spotlight_published` | In-app only |
| Spotlight pending approval | All workspace admins | `spotlight_pending` | In-app + email |
| Spotlight approved | Spotlight creator | `spotlight_approved` | In-app |
| Spotlight rejected | Spotlight creator | `spotlight_rejected` | In-app + email |

### 7.2 Notification Payload (`data` JSONB)

```typescript
// spotlight_received / spotlight_published
{
  workspaceId: string
  workspaceSlug: string
  spotlightId: string      // nod.id
  senderName: string       // creator's displayName or name
  recipientNames: string[] // all recipient names
  summary: string          // first 100 chars of message
  pointsAwarded?: number   // per-person points (for spotlight_received)
}

// spotlight_pending
{
  workspaceId: string
  workspaceSlug: string
  spotlightId: string
  creatorName: string
  recipientCount: number
}

// spotlight_approved / spotlight_rejected
{
  workspaceId: string
  workspaceSlug: string
  spotlightId: string
  approverName: string
  rejectionNote?: string   // only on rejection
}
```

### 7.3 Email Templates

Two new email templates:

1. **Spotlight received**: "You've been spotlighted! [Creator] recognized you in [Workspace]." CTA: "View Spotlight" linking to the spotlight detail page.
2. **Spotlight rejected**: "[Admin] returned your spotlight for revision. Note: [rejection note]." CTA: "Edit Spotlight" linking to the composer with the draft loaded.

---

## 8. Admin Controls

All settings live in `workspace_spotlight_settings` and are managed through the existing workspace settings page at `workspace.$slug/settings.tsx`.

### 8.1 Settings Section: "Spotlight Recognition"

| Setting | Type | Default | Description |
|---|---|---|---|
| Enable spotlights | Toggle | `true` | Master toggle. When off, the spotlight composer is hidden for all roles. |
| Managers can create | Toggle | `true` | When `false`, only admins can create spotlights. |
| Require approval | Toggle | `false` | When `true`, manager-created spotlights require admin approval. Admin-created spotlights are never gated. |
| Default pin duration | Select | 3 days | Options: No pin, 1 day, 3 days, 1 week. |
| Max points per spotlight | Number | 1,000 | Upper limit on `pointsPerRecipient` per spotlight. |
| Monthly spotlight budget | Number (nullable) | Unlimited | Total points the workspace can spend on spotlights per month. Leave empty for unlimited. |
| Default distribution mode | Select | Each | "Each recipient gets full amount" or "Split equally among recipients". |

### 8.2 Approval Queue Access

- Dashboard widget: Shows count of pending spotlights (admin only).
- Settings page: Link to full approval queue page.
- Notification badge: Count shown in the sidebar navigation next to "Spotlights" when there are pending approvals.

### 8.3 Spotlight Analytics

Available in the existing analytics dashboard at `workspace.$slug/dashboard.tsx` (or the analytics sub-page).

**Metrics:**

- **Spotlights this month**: Count of published spotlights in the current calendar month.
- **Spotlights this quarter**: Same, for the quarter.
- **Top creators**: Managers/admins ranked by number of spotlights created. Table: Name, Role, Count.
- **Most spotlighted departments**: Departments of recipients, ranked. Bar chart.
- **Points spent via spotlights**: Total points awarded through spotlights this month.
- **Average engagement**: Mean reactions + responses per spotlight vs. per P2P nod.

These queries are added to `src/lib/workspace-analytics.functions.ts`.

---

## 9. Digital Badges / Certificates

### 9.1 Badge Attachment on Spotlights

The full badge catalog and badge management system is defined in doc `04-badges.md`. This section defines only the **spotlight-to-badge relationship**.

When creating a spotlight, the admin/manager can optionally select a badge from the workspace's badge catalog. The selected badge ID is stored in `nods.spotlightBadgeId`.

### 9.2 Badge Award Flow

Upon spotlight publish (immediate or scheduled):

1. For each recipient, create a row in the `member_badges` table (defined in doc 04) linking the member to the badge, with `sourceNodId` pointing to the spotlight.
2. The badge appears on the recipient's profile page in a "Badges" section.
3. The spotlight card in the feed displays the badge icon and name.

### 9.3 Schema Placeholder

Until doc 04 is implemented, `spotlightBadgeId` is a nullable UUID with no FK constraint. The migration in doc 04 will add:

```sql
ALTER TABLE nods ADD CONSTRAINT fk_nods_spotlight_badge
  FOREIGN KEY (spotlight_badge_id) REFERENCES badges(id);
```

### 9.4 Auto-Generated Certificate

A future enhancement (not in v1): auto-generate a PDF certificate for each spotlighted recipient. The certificate includes:
- Workspace logo and name
- Recipient name
- Spotlight message summary
- Date
- Creator's name and title
- Badge icon (if attached)

This is noted for future reference but is **out of scope** for this spec.

---

## 10. Edge Cases & Validation

### 10.1 Spotlight for someone who left the workspace

**Scenario:** A spotlight is published but the recipient deactivates or is removed from the workspace before they see it.

**Handling:**
- The spotlight remains visible in the feed — it is a historical record.
- The recipient's name is shown (from `nod_recipients.recipientName`, which is denormalized at creation time).
- Points already awarded remain in the recipient's `pointsTransactions` ledger. If the member is fully deleted, the FK `ON DELETE CASCADE` on `workspace_members` cascades to `pointsTransactions`. If only deactivated (`status: 'inactive'`), records are preserved.
- The recipient will not see in-app notifications.

### 10.2 Scheduled spotlight when creator loses manager role

**Scenario:** A manager creates a scheduled spotlight for next week. Before the publish date, the admin demotes them to `member`.

**Handling:**
- The scheduled spotlight **still publishes** at the scheduled time. The spotlight was authorized at creation time.
- Rationale: Cancelling already-approved/scheduled content due to a role change is surprising and creates operational risk. If the admin wants to cancel it, they can delete it.
- The cron job does not re-check the creator's current role.

### 10.3 Approval workflow: creator is also an admin

**Scenario:** The workspace has `requireApproval: true`. An admin creates a spotlight.

**Handling:** Admin-created spotlights **never** require approval, regardless of the `requireApproval` setting. The `approvalStatus` is set to `not_required`. Only manager-created spotlights go through the approval queue.

### 10.4 Pin collision: multiple spotlights pinned simultaneously

**Scenario:** Two spotlights are published in the same week, both with 3-day pin duration.

**Handling:**
- Multiple spotlights can be pinned at the same time. They appear as a **stack** at the top of the feed, ordered by `publishedAt DESC` (newest pinned spotlight first).
- There is no limit on concurrent pins. The admin can manually unpin any spotlight if the top-of-feed area becomes cluttered.
- The feed query uses `ORDER BY (pinned_until > NOW()) DESC, published_at DESC`, so all pinned items sort above unpinned ones.

### 10.5 Draft cleanup

**Scenario:** A manager starts a spotlight draft but never publishes it.

**Handling:**
- Drafts are retained indefinitely (same policy as P2P nod drafts).
- A future enhancement could add a cron job to soft-delete drafts older than 90 days, but this is out of scope for v1.
- Drafts are only visible to the creator.

### 10.6 Rejected spotlight re-submission

**Scenario:** A manager's spotlight is rejected. They want to edit and re-submit.

**Handling:**
- The rejected spotlight remains in `draft` status with `approvalStatus: 'rejected'`.
- The manager can open the spotlight in the composer (loaded via `getSpotlightById`), edit it, and click "Submit for Approval" again.
- On re-submission, `approvalStatus` resets to `pending`, and the admin is notified again.
- The `approvalNote` from the previous rejection is visible to the manager in the composer (read-only) as context for their edits.

### 10.7 Hero image upload failure

**Scenario:** The hero image upload to R2 fails after the spotlight form is submitted.

**Handling:**
- The image upload happens first (via the existing `uploadImage` server function), returning the URL. The URL is then passed to `createSpotlight`.
- If the upload fails, the spotlight is not created. The UI shows an error toast.
- The composer retains the form state so the user can retry.

### 10.8 Budget race condition

**Scenario:** Two admins create spotlights simultaneously, both within budget individually but exceeding it together.

**Handling:**
- The `awardSpotlightPoints` function runs inside a transaction.
- The budget check in `createSpotlight` reads `monthlySpotlightBudgetUsed` and the increment also runs inside the same transaction.
- For strict correctness under high concurrency, the budget update uses a row-level lock: `SELECT ... FOR UPDATE` on the settings row before checking remaining budget. However, given the low frequency of spotlight creation, the current optimistic approach (check, then update in transaction) is acceptable for v1.

### 10.9 Maximum recipients

**Limit:** 20 recipients per spotlight. This is enforced by the Zod schema (`recipientUserIds: z.array(z.string().uuid()).min(1).max(20)`). Rationale: Beyond 20, the card UI becomes unwieldy and the points cost may be unexpectedly high.

### 10.10 Empty message body

**Validation:** The `messageBody` field requires at least 1 character after HTML tag stripping. Enforced in the server function before insert.

---

## 11. Acceptance Criteria

### Core Flow
- [ ] Workspace admins can create, edit, publish, schedule, pin, unpin, and delete spotlights.
- [ ] Managers can create spotlights when `managersCanCreate` is true; blocked when false.
- [ ] Spotlights support 1-20 recipients selected from the workspace member directory.
- [ ] Spotlights accept an optional hero image (uploaded to R2, resized to 1200x630, WebP).
- [ ] Spotlights appear in the unified feed at `wall.tsx` with distinct visual treatment.
- [ ] Pinned spotlights sort above unpinned/chronological feed items.
- [ ] Multiple pinned spotlights stack in reverse-chronological order.
- [ ] Pin auto-expires after the configured duration (cron job or query-time check).

### Approval Workflow
- [ ] When `requireApproval` is true, manager-created spotlights enter `pending` approval status.
- [ ] Admin-created spotlights bypass approval regardless of the setting.
- [ ] Admins see pending spotlights in the approval queue page.
- [ ] Admins can approve (publishes or schedules) or reject (with optional note).
- [ ] Rejected spotlights can be edited and resubmitted by the creator.

### Points
- [ ] Points per recipient are configurable per spotlight, up to `maxPointsPerSpotlight`.
- [ ] Distribution mode (each/split) works correctly for multi-recipient spotlights.
- [ ] Points are deducted from the workspace spotlight budget (not individual allowance).
- [ ] Budget usage is tracked and enforced when `monthlySpotlightBudget` is set.
- [ ] Monthly budget resets on the first of each month.
- [ ] No points are awarded when `recognitionMode` is `cash`.
- [ ] `pointsTransactions` records are created with type `spotlight_received`.

### Scheduling
- [ ] Scheduled spotlights publish at the designated time via cron job.
- [ ] Scheduled spotlights are pinned starting from their actual publish time (not creation time).
- [ ] A scheduled spotlight with `pending` approval status publishes only after approval.

### Notifications
- [ ] Recipients receive `spotlight_received` notification (in-app + email).
- [ ] All workspace members receive `spotlight_published` notification (in-app).
- [ ] Admins receive `spotlight_pending` notification when a manager submits for approval.
- [ ] Creators receive `spotlight_approved` or `spotlight_rejected` notification.

### Digital Badges
- [ ] A badge can be selected from the workspace catalog and attached to a spotlight.
- [ ] Badge is awarded to all recipients upon spotlight publish.
- [ ] Badge appears on the spotlight card in the feed and on recipient profiles.

### Settings
- [ ] Spotlight settings are configurable per workspace by admins.
- [ ] Settings page includes all fields from section 8.1.
- [ ] Settings changes take effect immediately for new spotlights.

### UI
- [ ] Spotlight composer includes all fields: recipients, hero image, message, values, points, badge, pin duration, schedule.
- [ ] Spotlight card in feed is visually distinct: hero image banner, "Spotlight" badge, pin indicator.
- [ ] Approval queue page shows all pending spotlights with approve/reject actions.
- [ ] Mobile layout is responsive and usable for both composer and feed cards.

---

## 12. Migration Notes

### 12.1 Legacy `featuredOnWall` Nods

The existing `nods.featuredOnWall` boolean column is a precursor to the spotlight concept. Existing nods with `featuredOnWall: true` are effectively "legacy spotlights" — they were manually featured by an admin.

**Migration strategy:**

- Do **not** retroactively convert `featuredOnWall` nods to `postType: 'spotlight'`. They lack spotlight-specific data (hero image, points, badge) and the conversion adds no value.
- Keep `featuredOnWall` functional for backward compatibility. The feed query already includes this in its sort logic.
- Over time, deprecate `featuredOnWall` in favor of the spotlight pin mechanism. A future migration can:
  1. Set `postType = 'spotlight'` and `pinnedUntil = <some date>` on any remaining `featuredOnWall` nods.
  2. Drop the `featuredOnWall` column.
- This deprecation is **not** part of the v1 spotlight launch.

### 12.2 Migration Order

1. Add `postType` column and `post_type` enum (if not already done by doc 01).
2. Add `spotlight_approval_status` enum.
3. Add spotlight-specific columns to `nods` table.
4. Create `workspace_spotlight_settings` table.
5. Add new `notification_type` values.
6. Add new `points_tx_type` values.
7. Create indexes.

All steps are additive (new columns, new tables, new enum values). No existing data is modified. The migration is safe to run against a live database.

### 12.3 Rollback Plan

If rollback is needed:
- The new columns on `nods` are nullable and have no impact on existing queries.
- The `workspace_spotlight_settings` table can be dropped.
- New enum values cannot be easily removed in PostgreSQL (this is a known limitation). They can be left in place harmlessly.

---

## Appendix A: File Manifest

| File | Action | Description |
|---|---|---|
| `src/lib/db/schema/enums.ts` | Edit | Add `postTypeEnum`, `spotlightApprovalStatusEnum`, new notification/points type values |
| `src/lib/db/schema/nods.ts` | Edit | Add spotlight columns to `nods` table, new indexes |
| `src/lib/db/schema/teams.ts` | Edit | Add `workspaceSpotlightSettings` table |
| `src/lib/db/schema/index.ts` | No change | Already exports from `teams.ts` |
| `src/lib/workspace-spotlight.functions.ts` | Create | All spotlight server functions |
| `src/lib/workspace-auth.ts` | No change | Already has `requireWorkspaceManager` |
| `src/routes/_protected/workspace.$slug/spotlights.new.tsx` | Create | Spotlight composer page |
| `src/routes/_protected/workspace.$slug/spotlights.pending.tsx` | Create | Approval queue page |
| `src/routes/_protected/workspace.$slug/spotlights.$spotlightId.tsx` | Create | Spotlight detail page |
| `src/routes/_protected/workspace.$slug/wall.tsx` | Edit | Update feed query to include spotlights, render spotlight cards |
| `src/components/workspace/spotlight-card.tsx` | Create | Spotlight card component for the feed |
| `src/components/workspace/spotlight-composer.tsx` | Create | Spotlight creation/edit form component |
| `src/components/workspace/spotlight-approval-card.tsx` | Create | Card for the approval queue |
| `src/routes/_protected/workspace.$slug/settings.tsx` | Edit | Add spotlight settings section |
| `src/routes/_protected/workspace.$slug/dashboard.tsx` | Edit | Add pending spotlights widget |
| `src/lib/workspace-analytics.functions.ts` | Edit | Add spotlight analytics queries |
| `drizzle/NNNN_*.sql` | Create | Migration file (generated by `pnpm db:generate`) |

## Appendix B: Open Questions

These questions should be resolved before implementation begins:

1. **Should spotlights support audio messages?** The P2P nod composer supports audio. The spotlight composer could optionally include this. Current spec: audio is omitted from spotlights for simplicity in v1.

2. **Should the approval queue support bulk actions?** (Approve all, reject all.) Current spec: individual actions only. Bulk actions can be added later.

3. **Should there be a separate "Spotlights" tab in the feed filter?** Current spec: spotlights appear in the unified feed with a filter option. A dedicated tab could be added if the feed becomes too busy.

4. **Should the spotlight budget be separate from the workspace's general gift budget?** Current spec: yes, they are independent (`monthlySpotlightBudget` vs. `giftBudgetTotal`). Confirm this is the desired behavior.

5. **Should spotlight points be revocable?** If a spotlight is deleted after publishing, should the points be clawed back? Current spec: no. Points once awarded are permanent. Deletion only hides the spotlight from the feed.
