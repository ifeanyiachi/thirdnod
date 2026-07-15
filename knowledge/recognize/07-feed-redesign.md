# 07 -- Feed Redesign: The Recognition Hub

**Date:** 2026-07-13
**Scope:** Workspace feed -- the central aggregation surface for all Recognize products
**Companion docs:** 01 through 06 (peer-to-peer, spotlight, milestones, badges, nominations, incentives)

This is the UNIFYING document. The previous six Recognize specs each produce content that flows into ONE social feed. This document specifies how that feed works as the architectural centerpiece.

Written to be handed to a developer. Every section gives: current state, gap, data-model changes (Drizzle), server functions, UI/UX flow, edge cases, and acceptance criteria.

---

## 1. Overview

The feed is the homepage of the workspace recognition experience. It replaces the current "Wall" page (`workspace.$slug/wall.tsx`) with a social media-style feed inspired by Facebook/LinkedIn -- but purpose-built for workplace recognition.

**Core principles:**

- All recognition types flow into one reverse-chronological stream (with pins at top)
- Every post has a visually distinct card based on its `postType`
- Engagement is first-class: reactions, comments, boosts
- Filtering and search let members slice the feed by type, value, person, department, or time
- The feed is the default landing page when entering a workspace

**What changes from the current wall:**

| Current Wall | New Feed |
|---|---|
| Masonry grid of peer-to-peer nods only | Single-column chronological feed of ALL recognition types |
| Offset-based pagination (24/page) | Cursor-based infinite scroll |
| No real-time updates | "X new posts" banner with polling |
| Limited engagement (vote + reaction count) | Full engagement: emoji reactions, comments, boosts, shares |
| No composer on page | Integrated composer at top of feed |
| `wall.tsx` route | `feed.tsx` route (with redirect from old URL) |

---

## 2. Feed Architecture

### 2.1 Content Sources

Every item in the feed is a row in the `nods` table, distinguished by its `postType`:

| postType | Source | Created By |
|---|---|---|
| `peer_recognition` | Member sends a recognition | `workspace-nods.functions.ts` (existing `saveWorkspaceNod`) |
| `spotlight` | Admin features someone | Spotlight functions (spec 02) |
| `milestone` | Birthday/anniversary trigger | Milestone cron or manual (spec 03) |
| `badge_earned` | Badge auto-awarded or manual | Badge functions (spec 04) |
| `nomination_winner` | Nomination program concludes | Nomination functions (spec 05) |
| `incentive_completion` | Challenge goal reached | Incentive functions (spec 06) |
| `level_up` | Member reaches new points tier | Points functions |
| `group_recognition` | Multiple senders combined | Group nod aggregation |

### 2.2 Ordering

1. **Pinned items** at top -- posts where `pinnedUntil > now()`, ordered by `pinnedUntil DESC` (most recently pinned first)
2. **Chronological** -- remaining posts ordered by `publishedAt DESC`
3. Pinned items that have expired (`pinnedUntil < now()`) fall back to their chronological position

### 2.3 Infinite Scroll

Cursor-based pagination using `publishedAt` + `id` as the compound cursor (handles posts with identical timestamps). Each page returns 20 items.

### 2.4 Real-time Updates

Polling approach (simple, reliable):

- Client polls every 30 seconds for count of new posts since the most recent `publishedAt` in the current feed
- If count > 0, display a "N new posts" banner at the top of the feed (like Twitter)
- Clicking the banner prepends the new posts and scrolls to top
- For the currently expanded post detail (comments/reactions), poll every 15 seconds

No WebSocket/SSE in v1 -- the added complexity is not justified for the expected concurrency levels.

### 2.5 Filtering

Filter bar below the composer:

- **Post type pills:** All | Peer | Spotlight | Milestones | Awards | Challenges
- **Value tag dropdown:** lists all active `workspaceValues` for this workspace
- **Person search:** autocomplete against workspace members (matches as sender OR recipient)
- **Department dropdown:** distinct departments from `workspaceMembers`
- **Time range:** This week | This month | This quarter | All time

Active filters are reflected in URL search params for shareable filtered views:
```
/workspace/acme/feed?type=spotlight&valueId=abc123&time=month
```

Active filters appear as dismissible chips below the filter bar.

### 2.6 Search

Full-text search across:
- `messageBody` (post content)
- `summary`
- Sender/recipient names (via JOINs)
- `hashtags` array
- Value tag names (via JOIN)

Uses the existing `searchVector` tsvector column on `nods`, updated to include hashtags. Search is triggered from a magnifying glass icon in the feed header that expands to a search input.

---

## 3. Database Schema Changes

### 3.1 New Enum

```typescript
// src/lib/db/schema/enums.ts

export const postTypeEnum = pgEnum('post_type', [
  'peer_recognition',
  'spotlight',
  'milestone',
  'nomination_winner',
  'incentive_completion',
  'badge_earned',
  'level_up',
  'group_recognition',
])
```

### 3.2 Updated `nods` Table

Complete updated schema with new columns marked by comments:

```typescript
// src/lib/db/schema/nods.ts

import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  timestamp,
  jsonb,
  index,
  unique,
  check,
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'
import {
  nodStatusEnum,
  nodTypeEnum,
  postTypeEnum,               // NEW
  deliveryChannelEnum,
  deliveryStatusEnum,
  physicalDeliveryTypeEnum,
} from './enums'
import { users } from './users'
import { groupNods } from './group-nods'
import { workspaces } from './workspaces'
import { workspaceMembers } from './workspaces'
import { tsvector, encryptedText } from './custom-types'

export const nods = pgTable(
  'nods',
  {
    id: uuid().primaryKey().defaultRandom(),
    senderId: uuid('sender_id').references(() => users.id),
    groupNodId: uuid('group_nod_id').references(() => groupNods.id, {
      onDelete: 'cascade',
    }),
    workspaceId: uuid('workspace_id').references(() => workspaces.id),
    status: nodStatusEnum().default('draft'),
    nodType: nodTypeEnum('nod_type').default('individual'),

    // --- NEW: Feed post type ---
    postType: postTypeEnum('post_type').default('peer_recognition'),

    messageBody: text('message_body').notNull(),
    summary: varchar({ length: 150 }),
    slug: varchar({ length: 200 }).unique(),

    // --- NEW: Media attachment ---
    mediaUrl: varchar('media_url', { length: 500 }),
    mediaType: varchar('media_type', { length: 20 }),  // 'image' | 'gif'

    // --- NEW: Hashtags ---
    hashtags: text('hashtags').array(),

    // --- NEW: Type-specific metadata (JSONB) ---
    // Varies by postType:
    //   peer_recognition: {} (no extra data needed)
    //   spotlight: { spotlightProgramId?, nominatedByMemberId? }
    //   milestone: { milestoneType: 'birthday'|'work_anniversary', yearsOfService?: number }
    //   badge_earned: { badgeId, badgeName, badgeIconUrl }
    //   nomination_winner: { programId, programName, nominationId, justification }
    //   incentive_completion: { challengeId, challengeName, goalDescription, completersCount }
    //   level_up: { newLevel: number, levelName, previousLevel }
    //   group_recognition: { senderCount, collectivePoints }
    metadata: jsonb().default({}),

    // --- NEW: Pinning ---
    pinnedUntil: timestamp('pinned_until'),

    // --- NEW: Approval workflow (for spotlights) ---
    approvalStatus: varchar('approval_status', { length: 20 }),  // 'pending' | 'approved' | 'rejected'
    approvedByMemberId: uuid('approved_by_member_id').references(() => workspaceMembers.id),

    // --- NEW: Denormalized engagement counts ---
    reactionCount: integer('reaction_count').default(0),
    commentCount: integer('comment_count').default(0),
    boostCount: integer('boost_count').default(0),
    boostPointsTotal: integer('boost_points_total').default(0),

    // Existing columns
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
  },
  (t) => [
    index('idx_nods_sender_id').on(t.senderId),
    index('idx_nods_group_nod_id').on(t.groupNodId),
    index('idx_nods_workspace_id').on(t.workspaceId),
    index('idx_nods_status').on(t.status),
    index('idx_nods_nod_type').on(t.nodType),
    index('idx_nods_published_at').on(t.publishedAt),
    index('idx_nods_featured_on_wall').on(t.featuredOnWall),
    index('idx_nods_hidden_from_wall').on(t.hiddenFromWall),
    index('idx_nods_slug').on(t.slug),
    // NEW indexes
    index('idx_nods_post_type').on(t.postType),
    index('idx_nods_pinned_until').on(t.pinnedUntil),
    index('idx_nods_approval_status').on(t.approvalStatus),
    index('idx_nods_feed_cursor').on(t.workspaceId, t.publishedAt, t.id),
    index('idx_nods_hashtags').using('gin', t.hashtags),
  ],
)
```

### 3.3 No New Tables Required

The feed is an aggregation layer over existing tables. No new tables are introduced. The engagement tables (`nodReactions`, `nodResponses`, `recognitionVotes`, `pinnedNods`) remain unchanged. Denormalized counts on `nods` are updated via triggers or application-level increments.

### 3.4 Denormalized Counts Strategy

Adding `reactionCount`, `commentCount`, `boostCount`, and `boostPointsTotal` directly on the `nods` table avoids expensive aggregate subqueries on every feed page load.

Update strategy: increment/decrement in the same transaction as the INSERT/DELETE on the engagement table.

```typescript
// Example: when adding a reaction
await db.transaction(async (tx) => {
  await tx.insert(nodReactions).values({ nodId, userId, emoji })
  await tx
    .update(nods)
    .set({ reactionCount: sql`${nods.reactionCount} + 1` })
    .where(eq(nods.id, nodId))
})
```

### 3.5 Migration Notes

```sql
-- Migration: add feed columns to nods
ALTER TABLE nods ADD COLUMN post_type post_type DEFAULT 'peer_recognition';
ALTER TABLE nods ADD COLUMN media_url VARCHAR(500);
ALTER TABLE nods ADD COLUMN media_type VARCHAR(20);
ALTER TABLE nods ADD COLUMN hashtags TEXT[];
ALTER TABLE nods ADD COLUMN metadata JSONB DEFAULT '{}';
ALTER TABLE nods ADD COLUMN pinned_until TIMESTAMP;
ALTER TABLE nods ADD COLUMN approval_status VARCHAR(20);
ALTER TABLE nods ADD COLUMN approved_by_member_id UUID REFERENCES workspace_members(id);
ALTER TABLE nods ADD COLUMN reaction_count INTEGER DEFAULT 0;
ALTER TABLE nods ADD COLUMN comment_count INTEGER DEFAULT 0;
ALTER TABLE nods ADD COLUMN boost_count INTEGER DEFAULT 0;
ALTER TABLE nods ADD COLUMN boost_points_total INTEGER DEFAULT 0;

-- Backfill existing nods
UPDATE nods SET post_type = 'peer_recognition' WHERE post_type IS NULL;

-- Backfill denormalized counts
UPDATE nods SET reaction_count = (
  SELECT COUNT(*) FROM nod_reactions WHERE nod_reactions.nod_id = nods.id
);
UPDATE nods SET comment_count = (
  SELECT COUNT(*) FROM nod_responses WHERE nod_responses.nod_id = nods.id
);
UPDATE nods SET boost_count = (
  SELECT COUNT(*) FROM recognition_votes WHERE recognition_votes.nod_id = nods.id
);
UPDATE nods SET boost_points_total = COALESCE((
  SELECT SUM(points_awarded) FROM recognition_votes WHERE recognition_votes.nod_id = nods.id
), 0);

-- Create indexes
CREATE INDEX idx_nods_post_type ON nods(post_type);
CREATE INDEX idx_nods_pinned_until ON nods(pinned_until);
CREATE INDEX idx_nods_approval_status ON nods(approval_status);
CREATE INDEX idx_nods_feed_cursor ON nods(workspace_id, published_at, id);
CREATE INDEX idx_nods_hashtags ON nods USING GIN(hashtags);
```

---

## 4. Feed Card Components (Visual Specs)

All cards share a common outer shell:

```
+-------------------------------------------------------+
| [Avatar] Sender Name  verb  Recipient Name   Timestamp |
| [Post Type Badge]                                      |
|-------------------------------------------------------|
|                                                       |
|  [Card-type-specific body content]                    |
|                                                       |
|-------------------------------------------------------|
| [Value Tags as pills]                                 |
|-------------------------------------------------------|
| [Reactions] [Comments] [Boost] [Share]                |
+-------------------------------------------------------+
```

### 4a. Peer Recognition Card

The default and most common card type.

**Layout:**
- **Header:** Sender avatar + "recognized" + recipient avatar and name. Timestamp at right.
- **Body:** Message text (rich text with `#hashtag` highlighting in brand color). Truncated at 280 characters with "Read more" expand.
- **Media:** Optional image or GIF below the message, max-width 100%, rounded corners.
- **Value tags:** Colored pills below the body, each showing the emoji + name from `workspaceValues`.
- **Points badge:** If points were awarded, a small pill: "25 pts" with a coin icon.
- **Engagement bar:** Grouped emoji reaction counts | Comment count (speech bubble icon) | Boost button (rocket icon with count) | Share (link icon).

**Background:** No background asset in feed view (backgrounds are for the individual nod detail page only). Feed cards use a clean white surface.

### 4b. Spotlight Card

Visually elevated card for admin-featured recognitions.

**Layout:**
- **Badge:** Yellow "Spotlight" label at top-left with star icon.
- **Pin indicator:** If `pinnedUntil > now()`, show a small pin icon at top-right with "Pinned".
- **Hero area:** If the nod has a `mediaUrl`, display as a hero banner across the card top. Otherwise, use a gradient accent bar in the workspace `brandColor`.
- **Featured recipient:** Larger avatar (48px vs 32px standard), name in bold, job title below.
- **Description:** Full message body (no truncation for spotlights -- they are curated content).
- **Value tags:** Same as peer recognition.
- **Points awarded:** Prominently displayed if present.
- **Engagement bar:** Same as peer recognition.

### 4c. Milestone Card

Celebratory card with visual distinction based on milestone type.

**Birthday variant:**
- **Icon:** Cake icon in card header.
- **Border:** Subtle confetti-pattern border (CSS gradient, not an image).
- **Header:** "Happy Birthday, [Name]!" in heading font (`font-heading`).
- **Body:** Auto-generated or custom birthday message.
- **Pile-on section:** "12 people sent wishes" with preview of first 3 avatars, expandable to show all individual messages from `nodResponses`.
- **Engagement bar:** Replaces "Boost" with "Send Wishes" button that opens a comment input.

**Anniversary variant:**
- **Icon:** Trophy or calendar icon.
- **Years badge:** Large circular badge showing "5 Years" prominently.
- **Header:** "[Name] celebrates N years at [Workspace]!"
- **Body:** Congratulations message.
- **Pile-on section:** Same as birthday.

### 4d. Badge Earned Card

Compact celebratory card.

**Layout:**
- **Badge icon:** Displayed prominently at 64px, pulled from `metadata.badgeIconUrl`.
- **Header:** "[Name] earned [Badge Name]" with a medal icon.
- **Description:** Badge description text from `metadata`.
- **Animation:** Subtle shimmer CSS animation on the badge icon on first render (one-time, no replay).
- **Engagement bar:** Standard.

### 4e. Nomination Winner Card

Award-style card.

**Layout:**
- **Icon:** Trophy icon in gold (#D4A017).
- **Program name:** Shown as a subtitle label above the main content: "Employee of the Month -- Q3 2026".
- **Winner:** Large avatar + name + job title.
- **Justification:** The winning reason text from `metadata.justification`.
- **Points awarded:** Displayed prominently.
- **Link:** "View Hall of Fame" text link at bottom, routes to `/workspace/:slug/awards`.
- **Engagement bar:** Standard.

### 4f. Challenge Completion Card

Achievement card.

**Layout:**
- **Challenge image:** If the challenge has an image, display as a small thumbnail (80px) at the left of the header.
- **Header:** "[Name] completed [Challenge Name]" with a flag/checkmark icon.
- **Goal:** "Goal: Send 10 recognitions this month" -- the challenge description.
- **Progress:** "Final result: 12/10" with a filled progress bar.
- **Awards:** Points and/or badge earned listed as pills.
- **Completers count:** "14 people have completed this challenge" from `metadata.completersCount`.
- **Engagement bar:** Standard.

### 4g. Level Up Card

Progression milestone card.

**Layout:**
- **Level badge:** Circular badge showing new level number, colored by tier.
- **Header:** "[Name] reached Level [N]: [Level Name]" with an arrow-up icon.
- **Progress visualization:** Horizontal bar showing the journey from previous level to current level, with the new level highlighted.
- **Engagement bar:** Standard.

### 4h. Group Recognition Card

Aggregated card for when multiple people recognize the same person.

**Layout:**
- **Sender avatars:** Stack of overlapping avatars (show up to 5, then "+N more").
- **Header:** "N people recognized [Recipient Name]".
- **Expandable:** Click to expand and see individual messages, each with sender name and their message.
- **Collective points:** Total points from all senders combined: "150 pts total".
- **Value tags:** Union of all value tags from individual recognitions.
- **Engagement bar:** Standard (engagement is on the group post, not individual messages).

---

## 5. Feed Composer Component

### 5.1 Desktop Layout

Fixed at the top of the feed, above the filter bar.

**Collapsed state:**
```
+-------------------------------------------------------+
| [Your Avatar]  "Recognize someone..."  [Send Button]  |
+-------------------------------------------------------+
```

Clicking anywhere in the collapsed bar expands to full composer.

**Expanded state:**
```
+-------------------------------------------------------+
| [Your Avatar]                               [X Close] |
|-------------------------------------------------------|
| @mention recipient (autocomplete)                     |
|-------------------------------------------------------|
| Write your recognition message...                     |
| (textarea, auto-growing, min 2 rows, max 8 rows)     |
|                                                       |
|-------------------------------------------------------|
| [Value Tags] tag1  tag2  + Add value                  |
|-------------------------------------------------------|
| [Points: [25] pts]  [GIF] [Image]  [Schedule]        |
|-------------------------------------------------------|
|                              [Cancel]  [Post]         |
+-------------------------------------------------------+
```

**Features:**
- **@mention autocomplete:** Typing `@` opens a dropdown of workspace members, filtered by input. Select to set recipient.
- **Value tag selector:** Click "+ Add value" to open a dropdown of `workspaceValues`. Selected values appear as colored pills. Click pill to remove.
- **Points input:** Numeric input, constrained by member's `pointsAllowanceRemaining`. Shows balance: "25 of 100 remaining".
- **Media attachment:** GIF button opens a GIF picker (Giphy/Tenor API or simple URL input for v1). Image button opens file picker. Only one attachment allowed.
- **Hashtag auto-detection:** Hashtags (`#teamwork`, `#innovation`) are detected from message body on submission and stored in the `hashtags` array.
- **Schedule:** Opens a date/time picker to schedule the post for later (`scheduledAt`).
- **Post button:** Disabled until recipient and message are filled. Shows loading spinner during submission.

### 5.2 Mobile Layout

The composer becomes a floating action button (FAB) in the bottom-right corner (above the bottom navigation bar).

- FAB: circular button with a "+" icon, in brand color.
- Tapping FAB opens a bottom sheet with the full composer form.
- Bottom sheet is full-height on mobile with a drag handle to dismiss.

---

## 6. Server Functions

All functions in `src/lib/workspace-feed.functions.ts`. Each uses `createServerFn` from `@tanstack/react-start`.

### 6.1 getFeedPosts

Primary feed query with cursor-based pagination and filtering.

```typescript
import { z } from 'zod'
import { createServerFn } from '@tanstack/react-start'

const feedFiltersSchema = z.object({
  slug: z.string(),
  cursor: z.object({
    publishedAt: z.string().datetime(),
    id: z.string().uuid(),
  }).optional(),
  limit: z.number().min(1).max(50).default(20),
  postType: z.enum([
    'peer_recognition', 'spotlight', 'milestone',
    'nomination_winner', 'incentive_completion',
    'badge_earned', 'level_up', 'group_recognition',
  ]).optional(),
  valueId: z.string().uuid().optional(),
  memberId: z.string().uuid().optional(),          // filter by sender OR recipient
  department: z.string().optional(),
  search: z.string().max(200).optional(),
  timeRange: z.enum(['week', 'month', 'quarter', 'all']).default('all'),
})

export const getFeedPosts = createServerFn({ method: 'GET' })
  .validator(feedFiltersSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember(data.slug)
    // 2. Query pinned posts (pinnedUntil > now()) -- only on first page (no cursor)
    // 3. Query chronological posts with filters applied
    // 4. Cursor: WHERE (published_at, id) < (cursor.publishedAt, cursor.id)
    // 5. Batch-load: value tags, sender info, recipient info, user's reaction/vote status
    // Returns: { pinned: FeedPost[], items: FeedPost[], nextCursor: Cursor | null }
  })

// Return type
type FeedPost = {
  id: string
  slug: string
  postType: PostType
  messageBody: string
  messagePreview: string          // first 280 chars
  summary: string | null
  mediaUrl: string | null
  mediaType: string | null
  hashtags: string[]
  metadata: Record<string, unknown>
  pinnedUntil: string | null
  publishedAt: string
  sender: {
    id: string
    name: string
    avatarUrl: string | null
    jobTitle: string | null
    department: string | null
  }
  recipients: Array<{
    id: string
    name: string
    avatarUrl: string | null
    memberId: string | null
  }>
  values: Array<{
    id: string
    name: string
    emoji: string | null
    color: string | null
  }>
  reactionCount: number
  commentCount: number
  boostCount: number
  boostPointsTotal: number
  userReactions: string[]          // emoji list for current user
  userHasBoosted: boolean
  pointsAwarded: number | null
}
```

### 6.2 getFeedPost

Single post with full detail.

```typescript
const getFeedPostSchema = z.object({
  slug: z.string(),                // workspace slug
  postId: z.string().uuid(),
})

export const getFeedPost = createServerFn({ method: 'GET' })
  .validator(getFeedPostSchema)
  .handler(async ({ data }) => {
    // Returns: FeedPost with full messageBody (not truncated)
    //   + comments (first page)
    //   + grouped reactions (emoji -> count + list of user names)
    //   + boost details
  })
```

### 6.3 createFeedPost

For peer-to-peer recognition posts. Other post types are created by their respective domain functions but all write to the `nods` table with the appropriate `postType`.

```typescript
const createFeedPostSchema = z.object({
  slug: z.string(),
  recipientMemberIds: z.array(z.string().uuid()).min(1).max(5),
  messageBody: z.string().min(1).max(5000),
  valueIds: z.array(z.string().uuid()).max(5).optional(),
  points: z.number().int().min(0).optional(),
  mediaUrl: z.string().url().max(500).optional(),
  mediaType: z.enum(['image', 'gif']).optional(),
  scheduledAt: z.string().datetime().optional(),
})

export const createFeedPost = createServerFn({ method: 'POST' })
  .validator(createFeedPostSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember(data.slug)
    // 2. Validate recipient member IDs belong to workspace
    // 3. Extract hashtags from messageBody
    // 4. If points > 0, validate sender has sufficient allowance
    // 5. Insert nod with postType = 'peer_recognition'
    // 6. Insert nodRecipients
    // 7. Insert nodValueTags
    // 8. If points > 0, create pointsTransactions (debit sender allowance, credit recipient redeemable)
    // 9. Update searchVector
    // 10. If scheduledAt, set status = 'scheduled'; else set status = 'published', publishedAt = now()
    // Returns: { id, slug }
  })
```

### 6.4 updateFeedPost

Edit own post within a time window.

```typescript
const updateFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  messageBody: z.string().min(1).max(5000).optional(),
  valueIds: z.array(z.string().uuid()).max(5).optional(),
  mediaUrl: z.string().url().max(500).nullable().optional(),
  mediaType: z.enum(['image', 'gif']).nullable().optional(),
})

export const updateFeedPost = createServerFn({ method: 'POST' })
  .validator(updateFeedPostSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember
    // 2. Verify current user is the sender
    // 3. Verify post was published within last 15 minutes (edit window)
    // 4. Only peer_recognition posts are editable
    // 5. Update fields, re-extract hashtags if messageBody changed
    // 6. Update searchVector
    // Returns: { success: true }
  })
```

### 6.5 deleteFeedPost

Soft delete.

```typescript
const deleteFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
})

export const deleteFeedPost = createServerFn({ method: 'POST' })
  .validator(deleteFeedPostSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember
    // 2. Verify current user is sender OR has workspace_admin role
    // 3. Set deletedAt = now()
    // 4. If points were awarded, reverse the points transaction
    // Returns: { success: true }
  })
```

### 6.6 Reactions

```typescript
const toggleReactionSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  emoji: z.string().max(10),
})

export const toggleReaction = createServerFn({ method: 'POST' })
  .validator(toggleReactionSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember
    // 2. Check if reaction exists for (postId, userId, emoji)
    //    - If exists: DELETE and decrement nods.reactionCount
    //    - If not: INSERT and increment nods.reactionCount
    // 3. Both operations in a transaction
    // Returns: { added: boolean }
  })

const getReactionsSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
})

export const getReactions = createServerFn({ method: 'GET' })
  .validator(getReactionsSchema)
  .handler(async ({ data }) => {
    // Returns: Array<{ emoji: string, count: number, users: Array<{ id, name, avatarUrl }> }>
    // Grouped by emoji, with user details for tooltip display
  })
```

### 6.7 Comments

```typescript
const addCommentSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  body: z.string().min(1).max(2000),
})

export const addComment = createServerFn({ method: 'POST' })
  .validator(addCommentSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember
    // 2. Insert into nodResponses
    // 3. Increment nods.commentCount in transaction
    // 4. Send notification to post sender (if commenter != sender)
    // Returns: { id, body, user: { name, avatarUrl }, createdAt }
  })

const deleteCommentSchema = z.object({
  slug: z.string(),
  commentId: z.string().uuid(),
})

export const deleteComment = createServerFn({ method: 'POST' })
  .validator(deleteCommentSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember
    // 2. Verify current user is comment author OR workspace_admin
    // 3. DELETE from nodResponses
    // 4. Decrement nods.commentCount in transaction
    // Returns: { success: true }
  })

const getCommentsSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  cursor: z.string().datetime().optional(),
  limit: z.number().min(1).max(50).default(20),
})

export const getComments = createServerFn({ method: 'GET' })
  .validator(getCommentsSchema)
  .handler(async ({ data }) => {
    // Cursor-based pagination using createdAt
    // Returns: { items: Comment[], nextCursor: string | null }
  })
```

### 6.8 Boosts

```typescript
const boostPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  points: z.number().int().min(1),
})

export const boostPost = createServerFn({ method: 'POST' })
  .validator(boostPostSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember
    // 2. Check user hasn't already boosted this post
    // 3. Validate points against allowance (uses recognitionVotes table)
    // 4. Insert recognitionVote
    // 5. Debit voter's allowance, credit recipient's redeemable balance
    // 6. Increment nods.boostCount and nods.boostPointsTotal in transaction
    // Returns: { success: true, newBoostCount, newBoostPointsTotal }
  })

const removeBoostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
})

export const removeBoost = createServerFn({ method: 'POST' })
  .validator(removeBoostSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember
    // 2. Find and delete the recognitionVote for this user
    // 3. Reverse the points transaction
    // 4. Decrement nods.boostCount and nods.boostPointsTotal
    // Returns: { success: true }
  })
```

### 6.9 Moderation and Pinning

```typescript
const reportPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  reason: z.enum(['inappropriate', 'harassment', 'spam', 'other']),
  details: z.string().max(500).optional(),
})

export const reportPost = createServerFn({ method: 'POST' })
  .validator(reportPostSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember
    // 2. Insert into content_flags table (existing moderation table)
    // 3. Send notification to workspace admins
    // Returns: { success: true }
  })

const pinPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  durationDays: z.number().int().min(1).max(30).default(7),
})

export const pinPost = createServerFn({ method: 'POST' })
  .validator(pinPostSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember with workspace_admin role
    // 2. Set pinnedUntil = now() + durationDays
    // Returns: { success: true, pinnedUntil }
  })

const unpinPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
})

export const unpinPost = createServerFn({ method: 'POST' })
  .validator(unpinPostSchema)
  .handler(async ({ data }) => {
    // 1. requireWorkspaceMember with workspace_admin role
    // 2. Set pinnedUntil = null
    // Returns: { success: true }
  })
```

### 6.10 Hashtags

```typescript
const getHashtagSuggestionsSchema = z.object({
  slug: z.string(),
  query: z.string().min(1).max(50),
})

export const getHashtagSuggestions = createServerFn({ method: 'GET' })
  .validator(getHashtagSuggestionsSchema)
  .handler(async ({ data }) => {
    // Query distinct hashtags from nods in this workspace
    // Filter by prefix match against query
    // Returns: string[] (top 10 matches)
  })

const getTrendingHashtagsSchema = z.object({
  slug: z.string(),
  period: z.enum(['week', 'month']).default('week'),
})

export const getTrendingHashtags = createServerFn({ method: 'GET' })
  .validator(getTrendingHashtagsSchema)
  .handler(async ({ data }) => {
    // Unnest hashtags array, count occurrences within period
    // Returns: Array<{ hashtag: string, count: number }> (top 10)
  })
```

### 6.11 Feed Meta

```typescript
const getNewPostsCountSchema = z.object({
  slug: z.string(),
  since: z.string().datetime(),
})

export const getNewPostsCount = createServerFn({ method: 'GET' })
  .validator(getNewPostsCountSchema)
  .handler(async ({ data }) => {
    // Count nods where publishedAt > since AND workspaceId matches AND status = 'published' AND deletedAt IS NULL
    // Returns: { count: number }
  })

const searchFeedSchema = z.object({
  slug: z.string(),
  query: z.string().min(1).max(200),
  cursor: z.object({
    publishedAt: z.string().datetime(),
    id: z.string().uuid(),
  }).optional(),
  limit: z.number().min(1).max(50).default(20),
})

export const searchFeed = createServerFn({ method: 'GET' })
  .validator(searchFeedSchema)
  .handler(async ({ data }) => {
    // Full-text search using searchVector @@ plainto_tsquery
    // Ordered by ts_rank DESC, then publishedAt DESC
    // Returns: { items: FeedPost[], nextCursor: Cursor | null }
  })

const getFeedStatsSchema = z.object({
  slug: z.string(),
  period: z.enum(['week', 'month', 'quarter']).default('month'),
})

export const getFeedStats = createServerFn({ method: 'GET' })
  .validator(getFeedStatsSchema)
  .handler(async ({ data }) => {
    // Returns: {
    //   totalPosts: number,
    //   totalReactions: number,
    //   totalComments: number,
    //   topRecognizers: Array<{ name, avatarUrl, count }> (top 5),
    //   mostRecognized: Array<{ name, avatarUrl, count }> (top 5),
    //   postsByType: Record<PostType, number>,
    // }
  })
```

---

## 7. Real-time Updates

### 7.1 Polling Implementation

```typescript
// In the feed route component
const { data: feedData } = Route.useLoaderData()
const latestPublishedAt = feedData.items[0]?.publishedAt

const { data: newCount } = useQuery({
  queryKey: ['feed-new-posts', slug, latestPublishedAt],
  queryFn: () => getNewPostsCount({ slug, since: latestPublishedAt }),
  refetchInterval: 30_000,       // poll every 30 seconds
  enabled: !!latestPublishedAt,  // don't poll if feed is empty
})
```

### 7.2 "New Posts" Banner

When `newCount > 0`, render a sticky banner between the composer and the first feed item:

```
+-------------------------------------------------------+
| [Refresh icon]  N new posts -- click to load           |
+-------------------------------------------------------+
```

Clicking the banner:
1. Calls `getFeedPosts` with no cursor (fresh first page)
2. Prepends new items to the existing list
3. Scrolls to top
4. Resets the `latestPublishedAt` reference
5. Hides the banner

### 7.3 Live Comment/Reaction Updates

For the currently viewed post detail (expanded card or full page), poll comments and reactions every 15 seconds:

```typescript
const { data: comments } = useQuery({
  queryKey: ['post-comments', postId],
  queryFn: () => getComments({ slug, postId }),
  refetchInterval: 15_000,
})
```

---

## 8. Feed Filtering and Search

### 8.1 Filter Bar

Positioned between the composer and the feed items. Horizontal layout on desktop, horizontal scroll on mobile.

```
[All] [Peer] [Spotlight] [Milestones] [Awards] [Challenges] | [Values v] [Person v] [Dept v] [Time v]
```

**Post type pills:** Toggle buttons. "All" is default. Only one active at a time.

**Value tag dropdown:** Multi-select. Shows workspace values with emoji and color. Filter returns posts that have ANY of the selected values.

**Person dropdown:** Autocomplete search. Filters posts where the selected member is sender OR recipient.

**Department dropdown:** Single-select. Filters by sender's department from `workspaceMembers.department`.

**Time range dropdown:** Single-select. Default: "All time".

### 8.2 URL Params

All filters are synced to URL search params via TanStack Router's `searchParams`:

```typescript
const feedSearchSchema = z.object({
  type: z.enum([...postTypes]).optional(),
  valueId: z.string().uuid().optional(),
  memberId: z.string().uuid().optional(),
  department: z.string().optional(),
  time: z.enum(['week', 'month', 'quarter', 'all']).default('all'),
  q: z.string().optional(),
})
```

This makes filtered views shareable and bookmarkable.

### 8.3 Active Filter Chips

When any filter is active (other than defaults), display as a row of dismissible chips:

```
[x Spotlight] [x Engineering] [x This month]
```

Clicking the "x" on a chip removes that filter and refetches.

### 8.4 Search

A magnifying glass icon in the feed header. Clicking expands to a search input with a "Search recognitions..." placeholder.

Search results replace the feed content with the same card layout, with matching text highlighted. Clear search returns to the normal feed.

---

## 9. Engagement Mechanics

### 9.1 Reactions

**Emoji set:** A curated subset for workplace appropriateness:

| Emoji | Meaning |
|---|---|
| :clap: | Applause |
| :heart: | Love |
| :fire: | Fire / Awesome |
| :tada: | Celebration |
| :rocket: | Impressive |
| :100: | Perfect |
| :raised_hands: | Praise |
| :star: | Star |

Displayed below each post as grouped counts: `:clap: 5  :heart: 3  :fire: 2`

Clicking an emoji toggles the current user's reaction (add/remove). Clicking a "+" at the end of the reaction row opens the full emoji picker.

Hovering over a reaction count shows a tooltip with the names of the first 5 users who reacted, plus "+N more" if applicable.

### 9.2 Comments

Flat comments (not threaded) for simplicity. Members can @mention others in comments.

Comments are collapsed by default, showing only the count. Clicking "N comments" expands the comment section below the post.

Comment input includes @mention autocomplete. Comments are limited to 2000 characters.

### 9.3 Boosts

A "Boost" button with a rocket icon. Clicking opens a small popover to choose how many points to allocate (uses the existing `recognitionVotes` table and points system).

Display: "N boosts (X pts)" below the post.

A member can only boost a post once. The boost button changes to a filled state after boosting, with an option to undo.

### 9.4 Share

A link icon that copies the direct URL to the post (`/workspace/:slug/feed/:postId`) to the clipboard. Shows a brief "Link copied!" toast.

---

## 10. Mobile Responsiveness

### 10.1 Layout

- Feed cards stack full-width with 12px vertical spacing
- Card content uses the same structure but with tighter padding (12px vs 16px)
- Avatars scale down from 40px to 32px
- Media images are full-width within the card

### 10.2 Composer

- Collapsed: Fixed bar at top (same as desktop but narrower)
- Expanded: FAB (floating action button) in bottom-right opens a bottom sheet
- Bottom sheet is draggable to dismiss, full-height with the same form fields

### 10.3 Filters

- Filter bar becomes a horizontally scrollable row
- Dropdowns become bottom sheets on mobile
- Active filter chips wrap to a second row if needed

### 10.4 Navigation

- Bottom navigation bar includes "Feed" icon (first position)
- Feed icon shows a badge dot when new posts are available

### 10.5 Gestures

No swipe gestures in v1 to avoid complexity. Standard tap interactions only.

---

## 11. Performance Considerations

### 11.1 Query Optimization

**Feed query plan:** The primary feed query JOINs:
- `nods` (base)
- `nodRecipients` (LEFT JOIN for recipient names)
- `users` AS sender (LEFT JOIN for sender info)
- `workspaceMembers` (LEFT JOIN for sender department, job title)

Aggregate counts (reactions, comments, boosts) are read from the denormalized columns on `nods` -- no subqueries.

Value tags and user reaction/boost status are batch-loaded in a second query after the main feed query returns (same pattern as current `getWorkspaceWallNods`).

**Compound cursor index:** `idx_nods_feed_cursor ON (workspace_id, published_at, id)` supports efficient cursor-based pagination without offset scanning.

### 11.2 Caching

TanStack Query cache settings:

| Query | staleTime | refetchInterval |
|---|---|---|
| Feed posts (list) | 15s | -- |
| Feed post (single) | 30s | -- |
| Comments | 30s | 15s (when post detail is open) |
| New posts count | 0s | 30s |
| Reactions detail | 60s | -- |
| Feed stats | 300s | -- |
| Trending hashtags | 300s | -- |

### 11.3 Media

- Images and GIFs use `loading="lazy"` on `<img>` tags
- Images are resized server-side on upload via Sharp (existing pattern in `upload.functions.ts`): max 1200px width, WebP format
- GIFs are stored as-is (no server-side processing) with a max file size of 5MB

### 11.4 Future Optimizations

- **Virtual scrolling:** For feeds with 100+ items loaded, consider `@tanstack/react-virtual` to render only visible cards. Not in v1.
- **Materialized view:** If the feed query becomes a bottleneck, create a materialized view refreshed on a schedule. Not in v1.
- **Edge caching:** Feed data could be cached at the edge (Vercel) with short TTL for read-heavy workspaces. Not in v1.

---

## 12. Admin Feed Controls

Workspace admins (`workspace_admin` role) see additional controls on each feed card:

### 12.1 Per-Post Admin Actions

Accessible via a three-dot menu on the card:

- **Delete post** -- soft deletes (sets `deletedAt`). Shows confirmation dialog. If points were awarded, shows warning that points will be reversed.
- **Pin post** -- opens a duration picker (1 day, 3 days, 7 days, 14 days, 30 days, custom). Sets `pinnedUntil`.
- **Unpin post** -- removes pin (sets `pinnedUntil = null`).
- **Feature post** -- converts to spotlight type (sets `postType = 'spotlight'`). Only for peer_recognition posts.

### 12.2 Moderation Queue

Accessible from workspace settings or a shield icon in the feed header (admin only).

Displays posts flagged via `reportPost`, using the existing `content_flags` / `content_flag_reviews` tables. Admin can:
- Dismiss the flag
- Hide the post (`hiddenFromWall = true`)
- Delete the post (soft delete)
- Warn the sender (sends notification)

### 12.3 Feed Analytics

Available in the workspace dashboard (`workspace.$slug/dashboard.tsx`), not in the feed itself:

- Posts per day/week (line chart)
- Engagement rate: (reactions + comments + boosts) / posts
- Top contributors (senders) this period
- Most recognized (recipients) this period
- Post type distribution (pie chart)

---

## 13. Sidebar Components

The feed page includes a right sidebar (hidden on mobile) with contextual widgets:

### 13.1 Leaderboard Widget

```
Top Recognizers This Month
1. [Avatar] Jane D.     42 pts
2. [Avatar] John S.     38 pts
3. [Avatar] Maria L.    35 pts
4. [Avatar] Tom B.      28 pts
5. [Avatar] Sarah K.    25 pts

[View Full Leaderboard ->]
```

Links to `/workspace/:slug/leaderboard`.

### 13.2 Trending Values

```
Trending Values
#Innovation    28 mentions
#Teamwork      24 mentions
#CustomerFirst 19 mentions

[See all values ->]
```

Uses `getTrendingHashtags` but for value tags (workspace values tagged on posts this period).

### 13.3 Active Challenges

```
Active Challenges
[Progress bar 60%] Give 10 Recognitions  |  6 days left
[Progress bar 30%] Earn 5 Badges        |  21 days left

[View All Challenges ->]
```

Links to `/workspace/:slug/challenges`.

### 13.4 Upcoming Milestones

```
Coming Up This Week
[Cake] Jane's Birthday -- Jul 15
[Trophy] John's 3-Year Anniversary -- Jul 17

[See all milestones ->]
```

### 13.5 Quick Stats

```
Your Recognition Activity
You've recognized 8 people this month
You've received 3 recognitions
Points balance: 75 allowance | 150 redeemable
```

---

## 14. Navigation Changes

### 14.1 Rename and Restructure

The workspace sidebar navigation changes from:

```
Current:
- Dashboard
- Wall
- Nods (new)
- Leaderboard
- Store
```

To:

```
New:
- Feed          (was "Wall", now the default landing page)
- Challenges    (new, links to incentive challenges)
- Awards        (new, links to nomination programs / hall of fame)
- Leaderboard   (unchanged)
- Store         (unchanged)
- Team          (directory, milestones, org chart)
- Settings      (admin only)
```

### 14.2 Route Changes

| Old Route | New Route | Notes |
|---|---|---|
| `workspace.$slug/wall.tsx` | `workspace.$slug/feed.tsx` | Primary feed page |
| -- | `workspace.$slug/feed.$postId.tsx` | Individual post detail |
| `workspace.$slug/nods.new.tsx` | Removed | Composer is now inline on the feed |
| `workspace.$slug/nods.$nodId.tsx` | Redirect to `feed.$postId` | Backward compatibility |

### 14.3 Default Landing Page

When navigating to `/workspace/:slug`, redirect to `/workspace/:slug/feed` (currently redirects to `/workspace/:slug/wall`).

### 14.4 Route Redirects

```typescript
// In workspace.$slug route or middleware
// Redirect old wall URL to feed
if (pathname.endsWith('/wall')) {
  throw redirect({ to: '/workspace/$slug/feed', params: { slug } })
}
```

---

## 15. Edge Cases

### 15.1 Empty Feed

New workspace with no posts. Show an onboarding prompt:

```
+-------------------------------------------------------+
| [Illustration]                                        |
| Your recognition feed is empty!                       |
| Be the first to recognize a teammate.                 |
|                                                       |
| [Recognize Someone]  button (opens composer)          |
+-------------------------------------------------------+
```

### 15.2 System-Only Feed

Feed with only system-generated posts (milestones, auto-badges). Show a subtle nudge above the first post:

```
Tip: Your team's milestones are being celebrated automatically.
Add a personal touch -- recognize someone today!
```

Show once per session, dismissible.

### 15.3 Long Messages

- Truncate at 280 characters with a "Read more" link
- "Read more" expands the card in-place (no navigation)
- Full message is always visible on the post detail page

### 15.4 Deleted User's Posts

- Posts by deleted/deactivated members remain visible
- Sender shows as "[Former Member]" with a generic avatar
- Post is not editable or deletable by the former member (they can't log in)
- Workspace admins can still delete the post

### 15.5 Post with Deleted Recipient

- Post remains visible
- Recipient name shows as "[Former Member]" with a note: "This person is no longer a member"
- Points already awarded are not reversed

### 15.6 Rapid Posting (Rate Limiting)

- Max 10 peer_recognition posts per hour per member
- Max 30 peer_recognition posts per day per member
- System-generated posts (milestones, badges, etc.) are not rate-limited
- Rate limit is checked in `createFeedPost` before insertion
- If rate-limited, return a 429-style error with message: "You've reached the recognition limit. Try again in X minutes."

### 15.7 Offensive Content

- All peer_recognition posts pass through the existing content filter before publishing
- Uses the `content_filter_results` table
- If flagged, the post is held for admin review (`approvalStatus = 'pending'`) and not shown in the feed until approved
- Sender sees: "Your recognition is pending review"

### 15.8 Media Upload Failures

- If image/GIF upload fails, show an inline error: "Image upload failed. You can post without the image or try again."
- The post can be submitted without media
- Retry uploads client-side (up to 2 retries with exponential backoff)

### 15.9 Feed Loading Errors

- On initial load failure: show error state with "Something went wrong. Tap to retry." Full-page error boundary.
- On pagination failure (loading more): show inline error at bottom with retry button. Existing items remain visible.
- On polling failure (new posts count): silently skip, retry on next interval. No user-visible error.

### 15.10 Concurrent Edits

- If two admins try to pin/unpin the same post simultaneously, last write wins. No conflict resolution needed -- pinning is idempotent.
- If a post is deleted while someone is viewing it, the detail page shows "This recognition has been removed."

---

## 16. Migration Plan

### 16.1 Schema Migration

1. Run the migration to add new columns (section 3.5)
2. Backfill `postType = 'peer_recognition'` for all existing nods
3. Backfill denormalized counts from engagement tables
4. Backfill `featuredOnWall = true` nods: set `pinnedUntil` to a past timestamp (e.g., `2026-01-01`) so they appear as formerly pinned

### 16.2 Code Migration

1. Create `workspace-feed.functions.ts` with all new server functions
2. Create `workspace.$slug/feed.tsx` route
3. Create feed card components in `src/components/workspace/feed/`
4. Update sidebar navigation
5. Add redirect from `/wall` to `/feed`
6. Deprecate (but keep) `workspace.$slug/wall.tsx` with a redirect
7. Update `workspace.$slug/nods.$nodId.tsx` to redirect to `feed.$postId`

### 16.3 Feature Flag Rollout

Use a workspace-level feature flag to enable the new feed:

```typescript
// On the workspaces table or a feature_flags config
// If flag is enabled: show new feed route
// If flag is disabled: show old wall route

// In workspace layout loader:
const useFeedRedesign = workspace.featureFlags?.feedRedesign ?? false
if (useFeedRedesign && pathname.endsWith('/wall')) {
  throw redirect({ to: '/workspace/$slug/feed', params: { slug } })
}
```

Rollout plan:
1. Internal testing (ThirdNod workspace) -- 1 week
2. Opt-in beta (selected workspaces) -- 2 weeks
3. Default on, old wall accessible via direct URL -- 2 weeks
4. Old wall route removed -- final

### 16.4 Data Compatibility

- Existing `hiddenFromWall: false` nods appear in the feed
- Existing `hiddenFromWall: true` nods remain hidden
- The `featuredOnWall` column is superseded by `pinnedUntil` but not removed (backward compatibility during rollout)
- All existing engagement data (reactions, responses, votes) works unchanged -- the new feed reads from the same tables

---

## 17. Acceptance Criteria

### Feed Display
- [ ] Feed page loads at `/workspace/:slug/feed` and is the default workspace landing page
- [ ] Pinned posts appear at the top of the feed with a pin indicator
- [ ] Non-pinned posts appear in reverse chronological order below pinned posts
- [ ] Each post type renders with its visually distinct card layout (peer, spotlight, milestone, badge, nomination, challenge, level-up, group)
- [ ] Long messages are truncated at 280 characters with "Read more" that expands in-place
- [ ] Media (images/GIFs) display correctly within cards with lazy loading
- [ ] Hashtags in message body are highlighted in brand color
- [ ] Value tags display as colored pills with emoji on each card
- [ ] Points awarded are shown when applicable
- [ ] Empty feed shows onboarding prompt with CTA to recognize someone

### Infinite Scroll
- [ ] First page loads 20 items via cursor-based pagination
- [ ] Scrolling to bottom loads next page automatically (or via "Load more" button)
- [ ] Loading state shows skeleton cards during fetch
- [ ] No duplicate items when pages overlap
- [ ] Feed maintains scroll position when navigating back from a post detail

### Real-time Updates
- [ ] "N new posts" banner appears when new posts are published (polled every 30 seconds)
- [ ] Clicking the banner loads new posts and scrolls to top
- [ ] Banner disappears after loading new posts
- [ ] Comments and reactions update in real-time (15s polling) on expanded post detail

### Composer
- [ ] Composer is visible at top of feed in collapsed state
- [ ] Clicking collapsed composer expands to full form
- [ ] @mention autocomplete shows workspace members filtered by input
- [ ] Value tag selector shows workspace values and allows multi-select (max 5)
- [ ] Points input validates against sender's remaining allowance
- [ ] Image upload works with preview shown before posting
- [ ] GIF attachment works (URL input or picker)
- [ ] Hashtags are auto-extracted from message body on submission
- [ ] Schedule option sets `scheduledAt` and defers publishing
- [ ] Post button is disabled until recipient and message are provided
- [ ] Post button shows loading state during submission
- [ ] After successful post, the new post appears at top of feed and composer collapses
- [ ] On mobile, composer opens as a bottom sheet from a FAB

### Filtering
- [ ] Post type pills filter feed by `postType`
- [ ] Value tag dropdown filters by associated workspace value
- [ ] Person search filters by sender OR recipient
- [ ] Department dropdown filters by sender's department
- [ ] Time range filter limits posts to selected period
- [ ] Filters are reflected in URL search params (shareable)
- [ ] Active filters shown as dismissible chips
- [ ] Clearing all filters returns to unfiltered feed
- [ ] Filters combine (AND logic between different filter types)

### Search
- [ ] Search input in feed header searches across message body, names, hashtags, and value tags
- [ ] Search results display in the same card layout as the feed
- [ ] Clearing search returns to normal feed view
- [ ] Search works with cursor-based pagination for large result sets

### Engagement -- Reactions
- [ ] Clicking an emoji reaction toggles it (add/remove)
- [ ] Reaction counts update immediately (optimistic update)
- [ ] "+" button opens the curated emoji picker
- [ ] Hovering over a reaction count shows tooltip with reactor names
- [ ] Each user can add multiple different emoji reactions to the same post
- [ ] Each user can only add one of each emoji per post

### Engagement -- Comments
- [ ] Clicking "N comments" expands the comment section
- [ ] Comment input supports @mentions with autocomplete
- [ ] Comments are paginated (20 per page) with "Load more"
- [ ] Users can delete their own comments
- [ ] Admins can delete any comment
- [ ] Comment count on the card updates after adding/deleting

### Engagement -- Boosts
- [ ] Boost button opens a points input popover
- [ ] Points are validated against the booster's allowance balance
- [ ] Boost creates a `recognitionVote` and transfers points
- [ ] Boost count and total points display on the card
- [ ] A member can only boost a post once
- [ ] Boost can be undone (points reversed)

### Engagement -- Share
- [ ] Share button copies the direct post URL to clipboard
- [ ] Toast notification confirms "Link copied!"

### Admin Controls
- [ ] Admins see a three-dot menu on each card with: Delete, Pin, Unpin, Feature
- [ ] Delete soft-deletes and reverses points if applicable
- [ ] Pin opens a duration picker and sets `pinnedUntil`
- [ ] Unpin removes the pin immediately
- [ ] Feature converts a peer_recognition to spotlight
- [ ] Moderation queue is accessible to admins and shows flagged posts
- [ ] Admins can dismiss flags, hide posts, delete posts, or warn senders

### Sidebar
- [ ] Leaderboard widget shows top 5 recognizers with link to full leaderboard
- [ ] Trending values widget shows most-tagged values this week
- [ ] Active challenges widget shows current challenges with progress bars
- [ ] Upcoming milestones widget shows next 7 days of birthdays/anniversaries
- [ ] Quick stats show the current user's recognition activity
- [ ] Sidebar is hidden on mobile

### Navigation
- [ ] Sidebar shows "Feed" instead of "Wall"
- [ ] Feed is the default landing page for the workspace
- [ ] `/workspace/:slug/wall` redirects to `/workspace/:slug/feed`
- [ ] `/workspace/:slug/nods/:nodId` redirects to `/workspace/:slug/feed/:postId`
- [ ] Mobile bottom navigation includes Feed icon in first position
- [ ] Feed icon shows a badge dot when new posts are available

### Performance
- [ ] Feed loads first page in under 500ms (server response time)
- [ ] Subsequent pages load in under 300ms
- [ ] No layout shift when images load (aspect ratio preserved)
- [ ] TanStack Query cache prevents redundant fetches within staleTime windows
- [ ] Denormalized counts on `nods` are accurate (match actual counts in engagement tables)

### Edge Cases
- [ ] Rate limiting prevents more than 10 posts/hour and 30 posts/day per member
- [ ] Content filter catches offensive content and holds for review
- [ ] Deleted users' posts show "[Former Member]" as sender
- [ ] Posts with deleted recipients show "[Former Member]" as recipient
- [ ] Media upload failures show inline error with retry option
- [ ] Feed loading errors show appropriate error states with retry
- [ ] Posts deleted while being viewed show "This recognition has been removed"

### Migration
- [ ] All existing nods have `postType = 'peer_recognition'` after migration
- [ ] Denormalized counts match actual engagement table counts after backfill
- [ ] Old wall URL redirects to new feed URL
- [ ] Feature flag controls rollout per workspace
- [ ] No data loss during migration -- all existing posts, reactions, comments, and votes preserved

---

## Conventions

All patterns follow the existing codebase conventions documented in `CLAUDE.md`:

- **Server functions** in `src/lib/workspace-feed.functions.ts`, using `createServerFn` from `@tanstack/react-start`
- **Auth gating** via `requireWorkspaceMember(slug)` which returns `{ workspace, member, user }`
- **Database** via `db` from `src/lib/db` (Drizzle ORM over Neon serverless)
- **Validation** via Zod schemas passed to `.validator()`
- **UI components** use shadcn/ui patterns, styled with Tailwind CSS v4
- **Icons** from `lucide-react`
- **File uploads** via existing `upload.functions.ts` pattern (Sharp + R2)
- **Points** follow the no-float principle: all point values are integers
- **Migration workflow:** `db:generate` + `db:migrate` for production; `db:push` for dev iteration
