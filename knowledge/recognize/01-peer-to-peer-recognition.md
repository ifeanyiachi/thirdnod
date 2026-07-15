# Recognize: Peer-to-Peer Recognition

> Product 1 of 6 in the Recognize suite.
> Status: Spec Complete | Priority: P0 — Foundation product

---

## 1. Overview

### Product Name

**Peer-to-Peer Recognition** — the core social recognition feed within ThirdNod's Recognize B2B product.

### Purpose

Transform workspace recognition from a card-design experience into an instant, social-media-style recognition feed. Members can quickly shout out colleagues, tag company values, attach points, and engage with each other's recognitions — all in a scrollable feed that feels like a team's internal social network.

### Positioning Within the Recognize Suite

Peer-to-Peer Recognition is the foundation product. All other Recognize products (Spotlights, Milestones, Nominations, Incentives, Rewards Store) publish their outputs into this same feed. The feed is the central nervous system of workplace recognition.

The six Recognize products:

1. **Peer-to-Peer Recognition** (this doc) — member-to-member feed posts
2. **Spotlights** — manager/admin curated recognition with higher visibility
3. **Milestones** — automated birthday and work anniversary celebrations
4. **Nominations & Awards** — nomination cycles with voting and winner announcements
5. **Incentives** — challenge-based recognition with completion tracking
6. **Rewards Store** — points redemption marketplace (already partially built)

### How It Differs from the Current Nod System

| Aspect | Current (Card-Based Nod) | New (Feed Post) |
|--------|--------------------------|-----------------|
| Mental model | Design a greeting card | Post a status update |
| Creation flow | Multi-step: pick recipient, write message, customize design (background, swatch, font), optional audio, preview | Single-step: type message, @-mention recipient, optionally tag values and attach points |
| Visual output | Styled card with background image, typography | Clean feed post card (like LinkedIn/Facebook post) |
| Discovery | Wall page with masonry grid, search/filter | Infinite-scroll feed with inline engagement |
| Engagement | Vote button, view count | Reactions (emoji), comments (threaded), boosts — all visible inline |
| Attachments | Audio recording | GIF, image, audio (future) |
| Feed types | Only peer nods | Unified feed: peer recognition, spotlights, milestones, nomination winners, incentive completions |

### Unified Feed Model

Rather than creating a separate table, the existing `nods` table evolves to support all feed post types via a new `post_type` discriminator column. This keeps queries simple, preserves all existing data, and allows every Recognize product to flow through one feed with consistent reactions, comments, and point mechanics.

---

## 2. User Stories

### Core Recognition Flow

**US-1: Quick Recognition Post**
As a workspace member, I want to quickly recognize a colleague by typing a message, @-mentioning them, and posting to the feed, so that recognition is frictionless and happens in the moment.

**US-2: Attach Points to Recognition**
As a workspace member, I want to optionally attach points from my monthly allowance to a recognition post, so that my appreciation has tangible value.

**US-3: Tag Company Values**
As a workspace member, I want to tag one or more company values when recognizing someone, so that the recognition connects to our shared principles.

**US-4: Attach Media**
As a workspace member, I want to attach a GIF or image to my recognition post, so that I can make it more expressive and personal.

**US-5: Use Hashtags**
As a workspace member, I want to include hashtags in my recognition message (e.g. #teamwork, #above-and-beyond), so that recognitions are searchable by theme.

### Feed Engagement

**US-6: React to Recognitions**
As a workspace member, I want to react to recognition posts with emoji, so that I can show appreciation without writing a full comment.

**US-7: Comment on Recognitions**
As a workspace member, I want to comment on recognition posts, so that I can add context, congratulate, or join the conversation.

**US-8: Boost a Recognition**
As a workspace member, I want to boost (vote on) a recognition post, so that I can amplify great recognitions and optionally contribute points to the recipient.

**US-9: Filter and Search the Feed**
As a workspace member, I want to filter the feed by company values, specific people (sender or recipient), department, time range, and hashtags, so that I can find relevant recognitions.

**US-10: Infinite Scroll Feed**
As a workspace member, I want the feed to load more posts as I scroll down, so that browsing is seamless.

### Admin & Moderation

**US-11: Configure Points for Peer Recognition**
As a workspace admin, I want to configure whether points are required, optional, or disabled for peer recognition posts, and set allowance amounts, so that I control the economics of recognition.

**US-12: Moderate the Feed**
As a workspace admin, I want to hide or delete inappropriate recognition posts and comments, so that the feed remains professional and safe.

**US-13: View Recognition Analytics**
As a workspace admin, I want to see who is recognizing, who is being recognized, which values are most tagged, and department-level engagement metrics, so that I can understand recognition culture health.

---

## 3. Database Schema Changes

### 3.1 Changes to Existing `nods` Table

Add the following columns to the existing `nods` table in `src/lib/db/schema/nods.ts`:

```typescript
// New enum in src/lib/db/schema/enums.ts
export const postTypeEnum = pgEnum('post_type', [
  'peer_recognition',   // Product 1 — this doc
  'spotlight',          // Product 2 — admin/manager curated
  'milestone',          // Product 3 — automated birthday/anniversary
  'nomination_winner',  // Product 4 — nomination cycle winner
  'incentive_completion', // Product 5 — challenge completion
]);

// New enum for media type
export const mediaTypeEnum = pgEnum('media_type', [
  'image',
  'gif',
]);

// New enum for peer recognition points requirement
export const pointsRequirementEnum = pgEnum('points_requirement', [
  'required',   // Must attach points to post
  'optional',   // Can optionally attach points (default)
  'disabled',   // Points cannot be attached
]);
```

New columns on the `nods` table:

```typescript
// Add to the nods table definition in src/lib/db/schema/nods.ts

postType: postTypeEnum('post_type').default('peer_recognition'),

// Media attachment (GIF or image)
mediaUrl: varchar('media_url', { length: 500 }),
mediaType: mediaTypeEnum('media_type'),
mediaWidth: integer('media_width'),
mediaHeight: integer('media_height'),

// Hashtags extracted from message body, stored for indexed search
hashtags: text('hashtags').array().default([]),
```

New column on the `workspaces` table:

```typescript
// Add to the workspaces table definition in src/lib/db/schema/workspaces.ts

peerRecognitionPointsRequirement: pointsRequirementEnum(
  'peer_recognition_points_requirement'
).default('optional'),
```

### 3.2 New Index

Add to `nods.ts` after the table definition:

```typescript
export const nodsPostTypeIdx = index('nods_post_type_idx').on(nods.postType);
export const nodsHashtagsIdx = index('nods_hashtags_idx').using('gin', nods.hashtags);
```

### 3.3 Existing Tables Reused As-Is

The following tables require **no changes** and are reused directly:

| Table | Purpose in Feed |
|-------|----------------|
| `nod_recipients` | Links feed post to the recognized member |
| `nod_reactions` | Emoji reactions on feed posts |
| `nod_responses` | Comments/replies on feed posts |
| `nod_value_tags` | Maps feed posts to company values |
| `recognition_votes` | Boost/upvote on feed posts |
| `workspace_values` | Company values for tagging |
| `workspace_members` | Member points balances, roles, departments |
| `points_transactions` | Points ledger for all movements |
| `notifications` | Notification delivery |
| `notification_preferences` | Per-user notification settings |
| `nod_tags` | Freeform tags on posts |

### 3.4 Migration SQL

The migration adds columns to existing tables and creates new enums. No data is lost.

```sql
-- Create new enums
CREATE TYPE "post_type" AS ENUM (
  'peer_recognition', 'spotlight', 'milestone',
  'nomination_winner', 'incentive_completion'
);
CREATE TYPE "media_type" AS ENUM ('image', 'gif');
CREATE TYPE "points_requirement" AS ENUM ('required', 'optional', 'disabled');

-- Add columns to nods table
ALTER TABLE "nods" ADD COLUMN "post_type" "post_type" DEFAULT 'peer_recognition';
ALTER TABLE "nods" ADD COLUMN "media_url" varchar(500);
ALTER TABLE "nods" ADD COLUMN "media_type" "media_type";
ALTER TABLE "nods" ADD COLUMN "media_width" integer;
ALTER TABLE "nods" ADD COLUMN "media_height" integer;
ALTER TABLE "nods" ADD COLUMN "hashtags" text[] DEFAULT '{}';

-- Add column to workspaces table
ALTER TABLE "workspaces" ADD COLUMN "peer_recognition_points_requirement"
  "points_requirement" DEFAULT 'optional';

-- Indexes
CREATE INDEX "nods_post_type_idx" ON "nods" ("post_type");
CREATE INDEX "nods_hashtags_idx" ON "nods" USING gin ("hashtags");
```

### 3.5 Backfill Existing Data

All existing nods with `workspace_id IS NOT NULL` and `status = 'published'` should have `post_type` set to `'peer_recognition'`. The column default handles this automatically since `DEFAULT 'peer_recognition'` is applied, so no explicit backfill query is needed for existing rows.

---

## 4. Server Functions

All new feed functions go in `src/lib/workspace-feed.functions.ts`. Existing functions in `workspace-nods.functions.ts`, `workspace-votes.functions.ts`, `workspace-points.functions.ts`, and `workspace-values.functions.ts` remain unchanged and continue to serve their current consumers. The feed functions are a higher-level layer that composes the lower-level operations.

### 4.1 createFeedPost

Creates a new peer recognition post in the feed.

```typescript
// src/lib/workspace-feed.functions.ts

import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'

const createFeedPostSchema = z.object({
  slug: z.string(),
  recipientMemberId: z.string().uuid(),
  messageBody: z.string().min(1).max(5000),
  valueIds: z.array(z.string().uuid()).max(5).optional(),
  pointsToSend: z.number().int().min(0).max(10000).optional(),
  mediaUrl: z.string().url().max(500).optional(),
  mediaType: z.enum(['image', 'gif']).optional(),
  mediaWidth: z.number().int().positive().optional(),
  mediaHeight: z.number().int().positive().optional(),
})

export const createFeedPost = createServerFn({ method: 'POST' })
  .validator(createFeedPostSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate — get session, resolve workspace member
    // 2. Validate sender is an active workspace member
    // 3. Prevent self-recognition: recipientMemberId !== sender's member ID
    // 4. Resolve recipient member — verify they exist and are active
    // 5. Extract hashtags from messageBody using regex: /#[a-zA-Z0-9_-]+/g
    //    - Normalize to lowercase, deduplicate, cap at 10
    // 6. Check workspace.peerRecognitionPointsRequirement:
    //    - 'required': pointsToSend must be > 0, throw if missing
    //    - 'disabled': ignore pointsToSend, set to 0
    //    - 'optional': use whatever was sent (default 0)
    // 7. If pointsToSend > 0:
    //    - Check sender's pointsAllowanceRemaining >= pointsToSend
    //    - Throw if insufficient
    // 8. Validate mediaUrl/mediaType: if one is present, both must be
    // 9. Validate valueIds against workspace_values (active, same workspace)
    // 10. Begin transaction:
    //     a. Insert into nods: postType='peer_recognition', status='published',
    //        publishedAt=now(), senderId, workspaceId, messageBody, hashtags,
    //        mediaUrl, mediaType, mediaWidth, mediaHeight,
    //        hiddenFromWall=false, slug=generateSlug()
    //     b. Insert into nod_recipients: nodId, recipientName (from member),
    //        email (from member's user), claimedByUserId (member's userId)
    //     c. Insert into nod_value_tags for each valueId
    //     d. If pointsToSend > 0: call awardPoints() — deducts from sender
    //        allowance, credits recipient redeemable balance, creates
    //        points_transactions entries
    // 11. Outside transaction: fire notifications (see Section 7)
    // 12. Return { postId: nod.id, slug: nod.slug }
  })
```

### 4.2 getFeedPosts

Fetches paginated feed posts with infinite scroll support.

```typescript
const getFeedPostsSchema = z.object({
  slug: z.string(),
  cursor: z.string().datetime().optional(), // publishedAt of last item
  limit: z.number().int().min(1).max(50).default(20),
  // Filters
  search: z.string().max(200).optional(),
  valueId: z.string().uuid().optional(),
  senderId: z.string().uuid().optional(),   // filter by who sent
  recipientId: z.string().uuid().optional(), // filter by who received
  department: z.string().max(255).optional(),
  hashtag: z.string().max(50).optional(),
  time: z.enum(['all', 'today', 'week', 'month', 'quarter']).default('all'),
  postType: z.enum([
    'peer_recognition', 'spotlight', 'milestone',
    'nomination_winner', 'incentive_completion',
  ]).optional(),
  sort: z.enum(['recent', 'popular']).default('recent'),
})

export const getFeedPosts = createServerFn({ method: 'GET' })
  .validator(getFeedPostsSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, resolve workspace
    // 2. Build query on nods table:
    //    - WHERE workspaceId = workspace.id
    //    - AND status = 'published'
    //    - AND deletedAt IS NULL
    //    - AND hiddenFromWall = false
    //    - Apply cursor: AND publishedAt < cursor (for 'recent' sort)
    // 3. Apply filters:
    //    - search: full-text search on search_vector (already indexed)
    //    - valueId: JOIN nod_value_tags WHERE workspaceValueId = valueId
    //    - senderId: WHERE senderId = senderId
    //    - recipientId: JOIN nod_recipients WHERE claimedByUserId = recipientId
    //    - department: JOIN workspace_members ON senderId WHERE department = dept
    //    - hashtag: WHERE hashtag = ANY(hashtags) (use arrayContains or SQL)
    //    - time: WHERE publishedAt >= computed_start_date
    //    - postType: WHERE postType = postType
    // 4. Apply sort:
    //    - 'recent': ORDER BY publishedAt DESC
    //    - 'popular': ORDER BY (reaction_count + vote_count + comment_count) DESC,
    //      publishedAt DESC. Use subqueries or lateral joins for counts.
    // 5. LIMIT = data.limit + 1 (to determine hasMore)
    // 6. For each post, load:
    //    - Sender: user name, image, department, jobTitle
    //    - Recipients: from nod_recipients (name, user image, userId)
    //    - Value tags: from nod_value_tags JOIN workspace_values
    //    - Reaction summary: GROUP BY emoji, COUNT, plus whether current user
    //      reacted with each emoji
    //    - Comment count: COUNT from nod_responses
    //    - Latest 2 comments (preview): from nod_responses ORDER BY createdAt ASC
    //      LIMIT 2, with user name and image
    //    - Vote count: COUNT from recognition_votes
    //    - Whether current user voted: EXISTS recognition_votes where voter = me
    //    - Points awarded: SUM from points_transactions where type='received'
    //      and nodId = nod.id (or from the nod creation flow amount)
    // 7. Return {
    //      items: FeedPost[],
    //      nextCursor: items.length > limit ? items[limit-1].publishedAt : null,
    //      hasMore: items.length > limit,
    //    }
  })
```

**Return type `FeedPost`:**

```typescript
type FeedPost = {
  id: string
  postType: 'peer_recognition' | 'spotlight' | 'milestone' |
            'nomination_winner' | 'incentive_completion'
  slug: string
  messageBody: string
  summary: string | null
  publishedAt: string // ISO datetime
  sender: {
    userId: string
    name: string
    imageUrl: string | null
    department: string | null
    jobTitle: string | null
  }
  recipients: Array<{
    id: string
    name: string
    userId: string | null
    imageUrl: string | null
  }>
  valueTags: Array<{
    id: string
    name: string
    emoji: string | null
    color: string | null
  }>
  hashtags: string[]
  media: {
    url: string
    type: 'image' | 'gif'
    width: number | null
    height: number | null
  } | null
  pointsAttached: number
  reactions: Array<{
    emoji: string
    count: number
    userReacted: boolean // whether current user used this emoji
  }>
  commentCount: number
  commentPreview: Array<{
    id: string
    body: string
    userName: string
    userImage: string | null
    createdAt: string
  }>
  voteCount: number
  userVoted: boolean
  isFeatured: boolean
}
```

### 4.3 getFeedPost

Fetches a single feed post with full details (all comments loaded).

```typescript
const getFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
})

export const getFeedPost = createServerFn({ method: 'GET' })
  .validator(getFeedPostSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, resolve workspace
    // 2. Fetch nod by id WHERE workspaceId = workspace.id AND deletedAt IS NULL
    // 3. Load all related data (same as getFeedPosts but all comments, not preview)
    // 4. Return FeedPostDetail (FeedPost + full comments array)
    // Throw 404 if not found or if status is 'deleted'
    // If status is 'hidden', only return if current user is admin
  })
```

### 4.4 deleteFeedPost

Soft-deletes a feed post. Allowed by the post sender or workspace admin.

```typescript
const deleteFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
})

export const deleteFeedPost = createServerFn({ method: 'POST' })
  .validator(deleteFeedPostSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, resolve workspace member
    // 2. Fetch nod, verify it exists and belongs to this workspace
    // 3. Authorization: sender can delete own post; workspace_admin can
    //    delete any post
    // 4. Set status = 'deleted', deletedAt = now()
    // 5. If points were attached, refund them:
    //    - Refund sender's allowance (if allowance period hasn't expired)
    //    - Deduct from recipient's redeemable balance
    //    - Create points_transactions with type='refund'
    // 6. Return { success: true }
  })
```

### 4.5 hideFeedPost

Hides a feed post from the wall. Admin-only moderation action.

```typescript
const hideFeedPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  reason: z.string().max(500).optional(),
})

export const hideFeedPost = createServerFn({ method: 'POST' })
  .validator(hideFeedPostSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, verify workspace_admin role
    // 2. Set hiddenFromWall = true on the nod
    // 3. Optionally log the moderation action (reason) in a moderation_log
    //    if such a table exists, otherwise store in nod's customization JSONB
    //    as { moderationReason: reason, moderatedAt: now(), moderatedBy: adminId }
    // 4. Return { success: true }
  })
```

### 4.6 toggleReaction

Adds or removes an emoji reaction on a feed post.

```typescript
const toggleReactionSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  emoji: z.string().min(1).max(10),
})

export const toggleReaction = createServerFn({ method: 'POST' })
  .validator(toggleReactionSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, resolve workspace member
    // 2. Check if reaction exists: nod_reactions WHERE
    //    nodId = postId AND userId = currentUser.id AND emoji = emoji
    // 3. If exists: DELETE it (toggle off). Return { action: 'removed' }
    // 4. If not exists: INSERT it (toggle on)
    //    - Cap total unique emojis per post at 20 (prevent spam)
    //    - Cap reactions per user per post at 10 different emojis
    //    - Return { action: 'added' }
    // 5. If added and poster is not current user, fire notification
    //    (type: 'reaction')
    // 6. Return { action, reactionSummary } — updated reaction counts
  })
```

### 4.7 addComment

Adds a text comment to a feed post.

```typescript
const addCommentSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  body: z.string().min(1).max(2000),
})

export const addComment = createServerFn({ method: 'POST' })
  .validator(addCommentSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, resolve workspace member
    // 2. Verify nod exists, is published, not deleted
    // 3. Insert into nod_responses: nodId, userId, responseBody = body
    // 4. Extract any @-mentions from body text for targeted notifications
    // 5. Fire notification to post sender (type: 'response')
    //    and to mentioned users
    // 6. Return { commentId, body, userName, userImage, createdAt }
  })
```

### 4.8 deleteComment

Deletes a comment. Allowed by comment author or workspace admin.

```typescript
const deleteCommentSchema = z.object({
  slug: z.string(),
  commentId: z.string().uuid(),
})

export const deleteComment = createServerFn({ method: 'POST' })
  .validator(deleteCommentSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, resolve workspace member
    // 2. Fetch nod_response by id
    // 3. Authorization: comment author can delete own; admin can delete any
    // 4. Hard-delete the row (comments don't need soft-delete history)
    // 5. Return { success: true }
  })
```

### 4.9 boostPost

Wraps the existing `voteOnRecognition` function with feed context.

```typescript
const boostPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
})

export const boostPost = createServerFn({ method: 'POST' })
  .validator(boostPostSchema)
  .handler(async ({ data }) => {
    // Delegates to existing voteOnRecognition logic in workspace-votes.functions.ts
    // This is a thin wrapper that:
    // 1. Calls voteOnRecognition({ slug, nodId: postId })
    // 2. Returns the result: { alreadyVoted, voteCount }
    // Keeping this wrapper allows feed-specific behavior later (e.g. boost
    // animations, feed-specific rate limits)
  })
```

### 4.10 unboostPost

Wraps the existing `unvoteRecognition` function.

```typescript
const unboostPostSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
})

export const unboostPost = createServerFn({ method: 'POST' })
  .validator(unboostPostSchema)
  .handler(async ({ data }) => {
    // Delegates to existing unvoteRecognition({ slug, nodId: postId })
    // Returns { refundedPoints }
  })
```

### 4.11 getComments

Fetches paginated comments for a feed post.

```typescript
const getCommentsSchema = z.object({
  slug: z.string(),
  postId: z.string().uuid(),
  cursor: z.string().datetime().optional(), // createdAt of last comment
  limit: z.number().int().min(1).max(50).default(20),
})

export const getComments = createServerFn({ method: 'GET' })
  .validator(getCommentsSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, resolve workspace
    // 2. Fetch nod_responses WHERE nodId = postId
    //    ORDER BY createdAt ASC
    //    WHERE createdAt > cursor (if provided)
    //    LIMIT limit + 1
    // 3. Join users table for commenter name and image
    // 4. Return { comments[], nextCursor, hasMore }
  })
```

### 4.12 uploadFeedMedia

Handles image/GIF upload for feed post attachments.

```typescript
const uploadFeedMediaSchema = z.object({
  slug: z.string(),
  file: z.instanceof(File),
  type: z.enum(['image', 'gif']),
})

export const uploadFeedMedia = createServerFn({ method: 'POST' })
  .validator(uploadFeedMediaSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, resolve workspace member
    // 2. Validate file:
    //    - image: max 5MB, types: image/jpeg, image/png, image/webp
    //    - gif: max 10MB, type: image/gif
    // 3. If image (not gif): optimize with Sharp — resize max 1200px width,
    //    convert to WebP, quality 80
    // 4. Upload to R2 via getR2Client(), PutObjectCommand
    //    Key: workspaces/{workspaceId}/feed/{uuid}.{ext}
    // 5. Return { url, type, width, height }
  })
```

### 4.13 getFeedAnalytics

Admin-only analytics for recognition patterns.

```typescript
const getFeedAnalyticsSchema = z.object({
  slug: z.string(),
  time: z.enum(['week', 'month', 'quarter', 'year']).default('month'),
})

export const getFeedAnalytics = createServerFn({ method: 'GET' })
  .validator(getFeedAnalyticsSchema)
  .handler(async ({ data }) => {
    // 1. Authenticate, verify workspace_admin
    // 2. Query aggregated stats for the time period:
    //    - totalPosts: COUNT of peer_recognition nods
    //    - totalPointsGiven: SUM of points in points_transactions type='given'
    //    - activeRecognizers: COUNT DISTINCT senderId
    //    - activeRecipients: COUNT DISTINCT recipients
    //    - avgPostsPerMember: totalPosts / active member count
    //    - topValues: GROUP BY workspace_value, count and rank
    //    - topRecognizers: top 10 senders by post count
    //    - topRecognized: top 10 recipients by recognition count
    //    - departmentBreakdown: posts per department (sender department)
    //    - engagementRate: (members who posted or reacted) / total members
    //    - dailyPostCounts: array of { date, count } for charting
    // 3. Return FeedAnalytics object
  })
```

### Deprecation Plan for Existing Functions

| Existing Function | Status | Notes |
|-------------------|--------|-------|
| `saveWorkspaceNod` | **Keep for now** | Still used for the card-based nod flow (personal nods, non-workspace). Feed posts use `createFeedPost` instead. Deprecate once all workspace recognition moves to the feed composer. |
| `getWorkspaceWallNods` | **Superseded by `getFeedPosts`** | The wall page switches to `getFeedPosts`. Keep `getWorkspaceWallNods` available for backward compatibility during migration but mark as deprecated. |
| `getWorkspaceNod` | **Keep** | Used for the single nod detail page (`nods.$nodId.tsx`), which continues to work. `getFeedPost` adds feed-specific context on top. |
| `getWorkspaceDashboardStats` | **Keep** | Dashboard route still uses this. |
| `getWorkspaceLeaderboard` | **Keep** | Leaderboard route still uses this. |
| All `workspace-votes.functions.ts` | **Keep** | `boostPost`/`unboostPost` are thin wrappers around these. |
| All `workspace-points.functions.ts` | **Keep** | Points infrastructure is unchanged. |
| All `workspace-values.functions.ts` | **Keep** | Values CRUD is unchanged. |

---

## 5. UI/UX Flow

### 5.1 Route Changes

| Current Route | New Route | Notes |
|---------------|-----------|-------|
| `workspace.$slug/wall.tsx` | `workspace.$slug/feed.tsx` | Rename. Add redirect from `/wall` to `/feed` for bookmarks. |
| `workspace.$slug/nods.new.tsx` | Keep as-is | The card-based creation flow remains available as "Send a Nod Card" (for personal-style nods). Feed posts are created inline via the feed composer. |
| `workspace.$slug/nods.$nodId.tsx` | Keep as-is | Single nod detail view continues to work for both card nods and feed posts. |

New route file: `src/routes/_protected/workspace.$slug/feed.tsx`

### 5.2 Feed Page (`workspace.$slug/feed.tsx`)

**Loader:**

```typescript
export const Route = createFileRoute('/_protected/workspace/$slug/feed')({
  validateSearch: z.object({
    search: z.string().optional(),
    valueId: z.string().uuid().optional(),
    senderId: z.string().uuid().optional(),
    recipientId: z.string().uuid().optional(),
    department: z.string().optional(),
    hashtag: z.string().optional(),
    time: z.enum(['all', 'today', 'week', 'month', 'quarter']).default('all'),
    postType: z.enum([
      'peer_recognition', 'spotlight', 'milestone',
      'nomination_winner', 'incentive_completion',
    ]).optional(),
    sort: z.enum(['recent', 'popular']).default('recent'),
  }),
  loader: async ({ params, search }) => {
    const [feed, values, myPoints] = await Promise.all([
      getFeedPosts({ slug: params.slug, ...search }),
      listValues({ slug: params.slug, activeOnly: true }),
      getMyPoints({ slug: params.slug }),
    ])
    return { feed, values, myPoints }
  },
  component: FeedPage,
})
```

**Layout structure:**

```
+-------------------------------------------------------+
|  [Feed Composer - collapsed by default]                |
|  "Recognize someone..."  [click to expand]             |
+-------------------------------------------------------+
|  [Filter Bar]                                          |
|  [Values: pill buttons] [Time: dropdown] [Sort] [More] |
+-------------------------------------------------------+
|  [Feed Post Card]                                      |
|  - Sender avatar + name + dept + time                  |
|  - "recognized [Recipient Name]"                       |
|  - [Value badges]                                      |
|  - Message body                                        |
|  - [Media attachment if any]                            |
|  - [Hashtags as clickable links]                        |
|  - [Points badge: "50 pts"]                            |
|  - [Reaction bar] [Comment count] [Boost button]       |
+-------------------------------------------------------+
|  [Feed Post Card]                                      |
|  ...                                                   |
+-------------------------------------------------------+
|  [Loading spinner / "Load more" on scroll]             |
+-------------------------------------------------------+
```

### 5.3 Feed Composer Component

**File:** `src/components/workspace/feed-composer.tsx`

**Collapsed state:**
- Displays as a single input-like bar with the current user's avatar on the left.
- Placeholder text: "Recognize someone..."
- Clicking anywhere expands the composer.

**Expanded state:**

```
+-------------------------------------------------------+
|  [User Avatar]                                         |
|                                                        |
|  [Recipient Picker]                                    |
|  Search/select a workspace member. Uses existing       |
|  MemberPicker pattern. Shows name + avatar + dept.     |
|  Required field.                                       |
|                                                        |
|  [Message Textarea]                                    |
|  Rich text area (plain text, not WYSIWYG).             |
|  Max 5000 chars. Supports @mentions for inline         |
|  references and #hashtags.                             |
|  Auto-grows up to 8 lines, then scrolls.              |
|                                                        |
|  [Value Tags - optional]                               |
|  Horizontal scrollable row of workspace value pills.   |
|  Click to toggle. Max 5 selected. Each shows emoji +   |
|  name.                                                 |
|                                                        |
|  [Points Input - conditional]                          |
|  Shown only if workspace pointsRequirement != disabled |
|  Number input with stepper (+/- buttons).              |
|  Shows "X pts remaining this month" helper text.       |
|  If 'required', field is required with min 1.          |
|  If 'optional', field defaults to 0.                   |
|                                                        |
|  [Action Row]                                          |
|  [GIF button] [Image button]  ...  [Post button]      |
|                                                        |
|  [Media Preview - if attached]                         |
|  Shows thumbnail with remove button.                   |
+-------------------------------------------------------+
```

**GIF Picker:** Opens a modal/popover. Since the app cannot call external APIs (like Tenor/Giphy) from the server without API keys, the GIF flow is:
- User selects a GIF file from their device (same as image upload).
- Alternatively, if a Giphy/Tenor integration is configured at the workspace level in the future, a GIF search UI can be added. For v1, treat GIF as a file upload (animated GIF from device).

**Image upload:** Opens file picker. Accepted types: JPEG, PNG, WebP. Max 5MB. Preview shown inline with remove button.

**Post button behavior:**
- Disabled until recipient selected AND message has at least 1 character.
- If points are required and 0, also disabled.
- On click: calls `uploadFeedMedia` (if media attached), then `createFeedPost`.
- Shows loading spinner on button during submission.
- On success: collapses composer, prepends new post to feed with animation, shows success toast.
- On error: shows error toast with message, does not collapse.

### 5.4 Feed Post Card Component

**File:** `src/components/workspace/feed-post-card.tsx`

**Layout:**

```
+-------------------------------------------------------+
|  [Sender Avatar] [Sender Name] [arrow] [Recipient]    |
|  [Sender Dept]  ·  [Time ago]            [... menu]   |
|                                                        |
|  [Value Badges Row - if any]                           |
|  [ emoji ValueName ] [ emoji ValueName ]               |
|                                                        |
|  [Message Body]                                        |
|  Rendered with hashtag highlighting and @mention links.|
|  Truncated at 500 chars with "See more" expand.        |
|                                                        |
|  [Media - if attached]                                 |
|  Image rendered with aspect ratio preserved.           |
|  GIF plays inline (no autoplay on mobile, tap to play).|
|  Max width: 100% of card. Rounded corners.             |
|                                                        |
|  [Hashtags Row - if any]                               |
|  #teamwork  #above-and-beyond  (clickable, filters)   |
|                                                        |
|  [Points Badge - if > 0]                               |
|  "50 pts" styled badge with coin icon                  |
|                                                        |
|  [Engagement Row - divider line above]                 |
|  [Reactions summary: emoji+count, emoji+count ...]    |
|  [X comments]  [X boosts]                              |
|                                                        |
|  [Action Row - divider line above]                     |
|  [React button] [Comment button] [Boost button]        |
|                                                        |
|  [Comment Preview - if any comments]                   |
|  Shows latest 2 comments inline.                       |
|  "View all X comments" link if more.                   |
|                                                        |
|  [Inline Comment Input - if comment button clicked]    |
|  [Avatar] [Type a comment...] [Send]                   |
+-------------------------------------------------------+
```

**Three-dot menu (...):**
- Own post: Edit (future), Delete
- Admin viewing any post: Hide from feed, Delete
- Other user's post: Report (future)

**Post type badge:** Each `postType` has a small visual indicator:
- `peer_recognition`: No badge (default type)
- `spotlight`: Star icon + "Spotlight" label
- `milestone`: Cake/calendar icon + "Milestone" label
- `nomination_winner`: Trophy icon + "Award Winner" label
- `incentive_completion`: Target icon + "Challenge Complete" label

### 5.5 Reaction Bar Component

**File:** `src/components/workspace/reaction-bar.tsx`

**Behavior:**
- Displays existing reactions as emoji pills with counts: `[thumbs-up 12] [heart 8] [fire 5]`
- Each pill is highlighted if the current user used that emoji.
- Clicking a highlighted pill removes the user's reaction (toggle off).
- Clicking a non-highlighted pill adds the user's reaction (toggle on).
- The "React" button in the action row opens an emoji picker popover with a curated set of 12 common emojis:
  `thumbs-up, heart, fire, clap, party, star, rocket, 100, raised-hands, trophy, sparkles, muscle`
- Selecting from the picker adds the reaction and closes the picker.
- Optimistic UI: update counts immediately, revert on error.

### 5.6 Comment Thread Component

**File:** `src/components/workspace/comment-thread.tsx`

**Behavior:**
- Shows 2 most recent comments below the post (preview mode).
- "View all X comments" link expands to show all comments (calls `getComments` with pagination).
- Each comment shows: user avatar, user name, comment body, time ago, and a delete button (for own comments or admin).
- Inline comment input at the bottom: avatar, text input, send button.
- On submit: calls `addComment`, prepends to comment list with optimistic update.
- Comments are ordered chronologically (oldest first), so newest comment appears at the bottom.

### 5.7 Filter Bar Component

**File:** `src/components/workspace/feed-filter-bar.tsx`

**Layout:**

```
[All Values v] [All Time v] [Popular | Recent] [Filters v]
```

- **Values dropdown:** Lists workspace values as checkable pills. Selecting one filters the feed by that value. Single-select for simplicity.
- **Time dropdown:** Options: All Time, Today, This Week, This Month, This Quarter.
- **Sort toggle:** Recent (default) | Popular. Toggle buttons.
- **Filters popover (advanced):** Opens a popover/drawer with:
  - Search text input
  - Person filter (sender or recipient) — uses MemberPicker
  - Department filter — dropdown of known departments
  - Hashtag filter — text input
  - Post type filter — checkboxes for each post type
  - "Apply" and "Clear all" buttons
- Active filters show as removable chips below the filter bar.

**URL sync:** All filter values are persisted as search params in the URL. Changing a filter updates the URL, which triggers the loader to re-fetch. This enables shareable filtered views and back-button support.

### 5.8 Empty Feed States

| Condition | Display |
|-----------|---------|
| No posts at all (new workspace) | Illustration + "No recognitions yet. Be the first to recognize a teammate!" + CTA button that opens the composer |
| No posts matching filters | "No recognitions match your filters." + "Clear filters" link |
| Error loading feed | "Something went wrong loading the feed. Try refreshing." + Retry button |

### 5.9 Mobile Responsiveness

- **Feed composer:** Full-width. On mobile, recipient picker uses a bottom sheet instead of a dropdown. Value tags wrap. Points input is full-width.
- **Feed post cards:** Full-width, no horizontal padding reduction beyond standard page margins. Media fills card width.
- **Filter bar:** Horizontal scroll for value pills. Sort toggle is compact. Advanced filters open as a bottom drawer instead of a popover.
- **Comment thread:** Full-width. Comment input is sticky at the bottom of the expanded thread.
- **Emoji picker:** Bottom sheet on mobile instead of popover.
- **Breakpoints:** Follow the existing app-shell pattern. Key breakpoint at `md` (768px) for switching between desktop popover and mobile bottom sheet patterns.

### 5.10 Loading & Skeleton States

- **Initial load:** Show 3 skeleton feed post cards (gray pulsing rectangles for avatar, name, message, engagement row).
- **Infinite scroll:** Show a small spinner at the bottom of the feed while loading the next page.
- **Post submission:** Optimistically add the new post at the top with a subtle "Posting..." overlay. Remove overlay when the server confirms.
- **Reaction/boost toggle:** Optimistic count update (increment/decrement immediately), revert on error.
- **Comment submission:** Optimistically append the comment with "Sending..." state. Replace with server response on success.

---

## 6. Points Integration

### 6.1 Points Attachment to Peer Recognition

When a member creates a peer recognition feed post, they can optionally attach points from their monthly allowance. This transfers points from the sender's `pointsAllowanceRemaining` to the recipient's `pointsRedeemableBalance`.

**Flow:**

1. Sender selects points amount in the composer (0 to their remaining allowance, capped at workspace max if configured).
2. On post creation, the system:
   a. Deducts `pointsToSend` from sender's `workspace_members.points_allowance_remaining`.
   b. Credits `pointsToSend` to recipient's `workspace_members.points_redeemable_balance`.
   c. Creates two `points_transactions`:
      - Sender: `{ type: 'given', balanceType: 'allowance', points: -pointsToSend, nodId }`
      - Recipient: `{ type: 'received', balanceType: 'redeemable', points: +pointsToSend, nodId }`
3. This logic already exists in the current `awardPoints()` utility called by `saveWorkspaceNod`. Reuse it in `createFeedPost`.

### 6.2 Admin Configuration Options

Managed via the existing workspace settings page and `setPointsPolicy` function. New setting: `peerRecognitionPointsRequirement`.

| Setting | Values | Effect |
|---------|--------|--------|
| `recognitionMode` | `cash`, `points`, `hybrid` | Determines whether points have monetary value. Existing. |
| `peerRecognitionPointsRequirement` | `required`, `optional`, `disabled` | **New.** Controls whether points must, may, or cannot be attached to peer recognition posts. |
| `monthlyPointsAllowance` | integer | Points granted to each member monthly. Existing. |
| `pointValue` | decimal | Cash value per point (for cash/hybrid modes). Existing. |
| `voteCostMode` | `allowance`, `free_capped`, `free` | Whether boosting costs points. Existing. |
| `maxVotesPerRecognition` | integer or null | Max boosts per post. Existing. |
| `pointsExpireMonths` | integer or null | Months until unredeemed points expire. Existing. |

### 6.3 Monthly Allowance Reset

The existing allowance reset mechanism applies unchanged. On the allowance period boundary (monthly):
- Each active member's `pointsAllowanceRemaining` resets to `monthlyPointsAllowance`.
- A `points_transactions` entry of type `allowance_grant` is created.
- A notification of type `allowance_granted` is sent.

The `pointsAllowancePeriodStart` on `workspace_members` tracks the current period.

### 6.4 Points Display in the Feed

- **Composer:** Shows "X pts remaining this month" below the points input.
- **Feed post card:** Shows a styled badge "50 pts" (coin icon + amount) if points were attached.
- **Boost button:** If `voteCostMode` is `allowance`, shows "Boost (1 pt)" to indicate cost. If `free` or `free_capped`, shows just "Boost".

---

## 7. Notifications

### 7.1 Notification Triggers

| Action | Recipient(s) | Notification Type | In-App | Email |
|--------|--------------|-------------------|--------|-------|
| New peer recognition post | The recognized person | `recognition_received` | Yes | Yes |
| Value tagged in recognition | The recognized person (if not already notified for the recognition) | `recognition_value_tagged` | Yes | No |
| Points received via recognition | The recognized person | `points_received` | Yes | Yes |
| Emoji reaction on your post | Post sender | `reaction` | Yes | No |
| Comment on your post | Post sender | `response` | Yes | Yes (digest) |
| Boost on your post | Post sender | `points_voted` | Yes | No |
| Points from boost on your post | Post sender (recipient of original recognition) | `points_voted` | Yes | No |
| @-mentioned in a comment | The mentioned user | `response` | Yes | No |
| Allowance reset | All workspace members | `allowance_granted` | Yes | Yes |

### 7.2 Notification Content Templates

**recognition_received (in-app):**
- Title: "[Sender Name] recognized you!"
- Body: Truncated message (first 100 chars) + "..." if longer
- Data: `{ nodId, workspaceSlug, senderId }`
- Tap action: Navigate to feed post

**recognition_received (email):**
- Subject: "[Sender Name] recognized you on [Workspace Name]"
- Body: Full message, value tags if any, points if any, CTA button "View Recognition"

**points_received (in-app):**
- Title: "You received [X] points!"
- Body: "From [Sender Name]'s recognition"
- Data: `{ nodId, workspaceSlug, points }`

**reaction (in-app):**
- Title: "[User Name] reacted [emoji] to your recognition"
- Body: Truncated original message (first 80 chars)
- Deduplicate: If multiple reactions within 5 minutes, batch into one: "[User1], [User2], and 3 others reacted to your recognition"

**response (in-app):**
- Title: "[User Name] commented on your recognition"
- Body: Truncated comment (first 100 chars)

### 7.3 Notification Preferences

Users control notifications via existing `notification_preferences` table. Each event type can be independently toggled for in-app and email delivery. No new notification types are needed — all types listed above already exist in the `notificationTypeEnum`.

### 7.4 Email Digest

For high-volume workspaces, comment notifications are batched into a digest. Rather than one email per comment, the system batches comments on the same post within a configurable window (default: 1 hour) and sends one email: "[X] people commented on your recognition" with the comment bodies listed.

Implementation: This is a future optimization. For v1, send individual emails per comment (respecting notification preferences). Add batching in a later iteration.

---

## 8. Admin Controls

### 8.1 Feed Moderation

**Location:** Inline on feed posts (three-dot menu) and in a dedicated moderation queue (admin only).

**Actions available to admins:**

| Action | Behavior |
|--------|----------|
| Hide post | Sets `hiddenFromWall = true`. Post is no longer visible in the feed. Sender sees a notice that their post was hidden. Reversible. |
| Unhide post | Sets `hiddenFromWall = false`. Post reappears in the feed. |
| Delete post | Sets `status = 'deleted'`, `deletedAt = now()`. Post is permanently removed from feed. Points refunded. Irreversible. |
| Delete comment | Hard-deletes the comment row. |

**Moderation log:** Store moderation actions in the nod's `customization` JSONB field under a `moderation` key:

```json
{
  "moderation": {
    "actions": [
      {
        "action": "hidden",
        "reason": "Inappropriate content",
        "by": "user-id",
        "at": "2026-07-13T10:00:00Z"
      }
    ]
  }
}
```

### 8.2 Points Configuration

Managed via the existing workspace settings page (`workspace.$slug/settings.tsx`). Add a new section: "Peer Recognition Points" with the `peerRecognitionPointsRequirement` dropdown (Required / Optional / Disabled). This sits alongside the existing points policy fields (`recognitionMode`, `monthlyPointsAllowance`, `pointValue`, `voteCostMode`, etc.) which are already editable via `setPointsPolicy`.

Add `peerRecognitionPointsRequirement` to the `setPointsPolicy` function's Zod schema:

```typescript
peerRecognitionPointsRequirement: z.enum(['required', 'optional', 'disabled']).optional(),
```

### 8.3 Value Tag Management

Already fully implemented via `workspace-values.functions.ts` (create, update, archive, reorder). No changes needed.

### 8.4 Analytics Dashboard

Add a "Recognition Analytics" tab to the workspace insights page (`workspace.$slug/insights.tsx`) or as a section within the dashboard. Uses `getFeedAnalytics`.

**Metrics displayed:**

- **Summary cards (top row):**
  - Total recognitions this period
  - Unique recognizers (members who sent at least one)
  - Unique recipients (members who received at least one)
  - Total points distributed
  - Engagement rate (% of members who posted, commented, or reacted)

- **Charts:**
  - Recognition trend: line chart of daily post counts over the period
  - Value distribution: horizontal bar chart showing which values are tagged most
  - Department breakdown: bar chart of recognitions sent per department

- **Tables:**
  - Top recognizers: name, department, posts sent, points given
  - Top recognized: name, department, posts received, points received

---

## 9. Edge Cases & Validation

### 9.1 Self-Recognition Prevention

- The `createFeedPost` handler must verify `recipientMemberId !== senderMemberId`.
- The recipient picker UI should exclude the current user from the member list.
- Error message: "You cannot recognize yourself. Select a colleague instead."

### 9.2 Deleted User Handling

- If a post sender's account is deactivated/deleted: post remains visible, sender name shows as-is (from the nod record), avatar shows a default placeholder.
- If a recipient's account is deactivated/deleted: post remains visible, recipient name shows as-is.
- Reactions and comments from deleted users: remain visible with "Former Member" name and default avatar. The `userId` FK is set to null on delete (already configured with `onDelete: 'set null'`).
- Points from deleted users: no refund. Points already credited to recipient remain.

### 9.3 Insufficient Points

- If sender tries to attach more points than their `pointsAllowanceRemaining`:
  - Server rejects with a clear error: "Insufficient points. You have X points remaining this month."
  - UI prevents this by capping the points input at the user's remaining allowance.
- If points requirement is `required` and sender has 0 allowance remaining:
  - UI shows a notice: "You've used all your points for this month. You can still recognize colleagues without points, or wait for your allowance to reset."
  - Actually, if points are required and allowance is 0, the user cannot post. Show: "You need at least 1 point to recognize someone. Your allowance resets on [date]."

### 9.4 Rate Limiting / Spam Prevention

| Limit | Value | Scope |
|-------|-------|-------|
| Feed posts per member per day | 20 | Per workspace member |
| Comments per member per hour | 30 | Per workspace member |
| Reactions per member per minute | 20 | Per workspace member |
| Media uploads per member per day | 10 | Per workspace member |

Implementation: Check counts in the handler before processing. Use simple database COUNT queries with time window. No external rate limiter needed for v1.

On limit hit, return HTTP 429 equivalent error with message: "You've reached the limit for [action]. Please try again later."

### 9.5 Message Validation

| Field | Constraint | Error Message |
|-------|-----------|---------------|
| `messageBody` | 1-5000 chars | "Message must be between 1 and 5000 characters." |
| `messageBody` | Must not be only whitespace | "Message cannot be empty." |
| `comment body` | 1-2000 chars | "Comment must be between 1 and 2000 characters." |
| `hashtags` | Max 10 per post | Silently cap at 10, taking the first 10 found. |
| `hashtag format` | Must match `/^#[a-zA-Z0-9_-]+$/` | Invalid hashtags are ignored (not extracted). |
| `valueIds` | Max 5, must be active values in the workspace | "You can tag up to 5 values." / "Invalid value selected." |
| `pointsToSend` | 0-10000, integer, <= remaining allowance | Validated by Zod and business logic. |

### 9.6 Content Filtering

For v1, no automated profanity or content filtering. Rely on admin moderation (hide/delete). Future iterations may add:
- Configurable word blocklist per workspace
- AI-based content moderation (flag for review)

### 9.7 Concurrent Points Operations

When two users simultaneously try to spend their allowance and the total would exceed their balance, the transaction must be atomic. The `awardPoints` function already handles this by using `UPDATE ... SET points_allowance_remaining = points_allowance_remaining - X WHERE points_allowance_remaining >= X` within a transaction. If the WHERE clause matches 0 rows, the transaction fails with an insufficient balance error.

### 9.8 Large Media Files

- Client-side validation checks file size before upload attempt.
- Server-side validation rejects files exceeding limits (5MB image, 10MB GIF).
- Upload progress is not shown for v1 (files are small enough for quick upload). Future: add progress indicator for larger files.

### 9.9 Hashtag Edge Cases

- Hashtags are case-insensitive: `#Teamwork` and `#teamwork` are the same. Normalize to lowercase before storing.
- Hashtags in code blocks or quoted text are still extracted (no markdown parsing for v1).
- Hashtag filter matches exact hashtag (not substring): searching for `#team` does not match `#teamwork`.

### 9.10 Feed Ordering Edge Cases

- **Popular sort with cursor pagination:** Popular sort uses a composite score (reactions + votes + comments). Since scores change over time, cursor-based pagination may show inconsistencies (a post's score changes between pages). Accept this for v1. Use `(score DESC, publishedAt DESC)` with cursor on `(score, publishedAt)`.
- **New post while scrolling:** If the user is scrolling through old posts and a new post is published, it will not appear in the current scroll position. A "New posts available" banner can appear at the top of the feed (similar to Twitter). Tapping it scrolls to top and refreshes. For v1, rely on manual pull-to-refresh or page reload.

---

## 10. Acceptance Criteria

### Feed Core

- [ ] Feed page loads at `workspace.$slug/feed` with infinite scroll pagination (20 posts per page)
- [ ] Visiting `workspace.$slug/wall` redirects to `workspace.$slug/feed`
- [ ] Feed posts display sender, recipient, message, time, and all metadata correctly
- [ ] Feed supports cursor-based pagination with correct "has more" detection
- [ ] Empty feed state renders with illustration and CTA to post first recognition

### Composer

- [ ] Feed composer is collapsed by default at the top of the feed
- [ ] Clicking the composer expands it with recipient picker, message input, value tags, points input, and media buttons
- [ ] Recipient picker searches workspace members and excludes the current user
- [ ] Message textarea supports hashtags (extracted and stored in `hashtags` array column)
- [ ] Value tag selection is limited to 5 active workspace values
- [ ] Points input respects `peerRecognitionPointsRequirement` setting:
  - [ ] `required`: points input is mandatory, minimum 1
  - [ ] `optional`: points input is shown with default 0
  - [ ] `disabled`: points input is hidden
- [ ] Points input cannot exceed user's remaining allowance
- [ ] Image upload (JPEG, PNG, WebP, max 5MB) works and shows preview
- [ ] GIF upload (max 10MB) works and shows preview
- [ ] Media can be removed before posting
- [ ] Post button is disabled until recipient and message are provided
- [ ] Successful post collapses composer, prepends post to feed, shows success toast
- [ ] Self-recognition is blocked with clear error message

### Engagement

- [ ] Emoji reactions can be toggled on/off with optimistic UI
- [ ] Reaction counts update correctly
- [ ] Emoji picker shows curated set of 12 emojis
- [ ] Comments can be added inline below a post
- [ ] Comment preview shows 2 most recent comments
- [ ] "View all X comments" loads full comment thread with pagination
- [ ] Comments can be deleted by author or admin
- [ ] Boost/unboost works with correct point deduction/refund per `voteCostMode`
- [ ] Boost count displays correctly

### Filtering & Search

- [ ] Filter by company value (single select from pills)
- [ ] Filter by time range (all, today, week, month, quarter)
- [ ] Sort by recent or popular
- [ ] Advanced filters: search text, sender, recipient, department, hashtag, post type
- [ ] Active filters show as removable chips
- [ ] Filter state is persisted in URL search params
- [ ] Clearing all filters resets to default view

### Points

- [ ] Points deducted from sender's allowance on post creation
- [ ] Points credited to recipient's redeemable balance on post creation
- [ ] Points refunded on post deletion (both sender and recipient balances adjusted)
- [ ] `points_transactions` entries created for all point movements
- [ ] Points badge displayed on feed posts when points > 0

### Notifications

- [ ] `recognition_received` notification sent to recipient (in-app + email)
- [ ] `points_received` notification sent when points attached
- [ ] `reaction` notification sent to post author on new reaction
- [ ] `response` notification sent to post author on new comment
- [ ] `points_voted` notification sent on boost (when applicable)
- [ ] Notifications respect user's `notification_preferences`

### Admin

- [ ] Admin can hide posts from feed (sets `hiddenFromWall = true`)
- [ ] Admin can delete any post (soft-delete with point refund)
- [ ] Admin can delete any comment
- [ ] Admin can configure `peerRecognitionPointsRequirement` in workspace settings
- [ ] Recognition analytics display correct metrics for selected time period

### Schema

- [ ] `post_type` column added to `nods` table with default `'peer_recognition'`
- [ ] `media_url`, `media_type`, `media_width`, `media_height` columns added to `nods`
- [ ] `hashtags` text array column added to `nods` with GIN index
- [ ] `peer_recognition_points_requirement` column added to `workspaces`
- [ ] New enums created: `post_type`, `media_type`, `points_requirement`
- [ ] Migration is backward-compatible (all new columns nullable or have defaults)

---

## 11. Migration Notes

### 11.1 Data Migration Strategy

The transition from the wall to the feed is **additive, not destructive**. All existing data remains intact.

**Schema migration:**

1. Run `pnpm db:generate` to generate migration files for the new columns and enums.
2. Run `pnpm db:migrate` to apply the migration.
3. All existing nods automatically get `post_type = 'peer_recognition'` via the column default. No explicit backfill needed.
4. All existing nods have `media_url = NULL`, `media_type = NULL`, `hashtags = '{}'`. Correct and expected.

**No data transformation needed.** The new columns are purely additive and the defaults match the semantics of existing data.

### 11.2 Route Migration

1. Create `workspace.$slug/feed.tsx` as the new primary feed route.
2. Update `workspace.$slug/wall.tsx` to redirect to the feed route:

```typescript
// src/routes/_protected/workspace.$slug/wall.tsx
import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_protected/workspace/$slug/wall')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/workspace/$slug/feed',
      params: { slug: params.slug },
    })
  },
})
```

3. Update all sidebar/navigation links from `/wall` to `/feed`.

### 11.3 Backward Compatibility

| Concern | Mitigation |
|---------|-----------|
| Bookmarked wall URLs | Redirect from `/wall` to `/feed` |
| Existing `nods.$nodId` detail page | Continues to work unchanged. Feed posts are nods. |
| `getWorkspaceWallNods` callers | Function remains available. Mark as `@deprecated` in JSDoc. |
| `saveWorkspaceNod` callers | Function remains available for card-based nod creation. |
| Existing nod customization (card design) | Preserved. Feed post cards do not render card designs — but the data is still there if a user views the nod detail page via `nods.$nodId`. |
| Admin panel (separate repo) | Admin panel uses the same `nods` table. New columns have defaults, so no admin panel changes are required for this migration. Admin panel features (moderation, analytics) can be added later. |
| Mobile app / API consumers (if any) | No external API exists. All data access is through server functions. No breaking changes. |

### 11.4 Feature Flags (Optional)

If a gradual rollout is desired, add a `feedEnabled` boolean to the `workspaces` table (default `true`). When `false`, the workspace continues to use the wall. When `true`, the workspace uses the feed. This allows per-workspace rollout.

For v1, skip the feature flag — launch the feed for all workspaces simultaneously since the wall-to-feed transition is purely a UI change with no data risk.

### 11.5 Rollback Plan

If the feed needs to be reverted:
1. Change the redirect in `wall.tsx` back to a normal page (restore original component).
2. The `post_type`, `media_*`, and `hashtags` columns remain in the database but are unused. They can be dropped in a future migration if the feed is permanently abandoned.
3. No data loss in either direction.

---

## Appendix A: File Inventory

New files to create:

| File | Purpose |
|------|---------|
| `src/lib/workspace-feed.functions.ts` | All feed server functions (Sections 4.1-4.13) |
| `src/routes/_protected/workspace.$slug/feed.tsx` | Feed page route |
| `src/components/workspace/feed-composer.tsx` | Inline feed composer component |
| `src/components/workspace/feed-post-card.tsx` | Individual feed post card |
| `src/components/workspace/reaction-bar.tsx` | Emoji reaction display + picker |
| `src/components/workspace/comment-thread.tsx` | Comment list + inline input |
| `src/components/workspace/feed-filter-bar.tsx` | Filter/sort bar for the feed |

Files to modify:

| File | Change |
|------|--------|
| `src/lib/db/schema/enums.ts` | Add `postTypeEnum`, `mediaTypeEnum`, `pointsRequirementEnum` |
| `src/lib/db/schema/nods.ts` | Add `postType`, `mediaUrl`, `mediaType`, `mediaWidth`, `mediaHeight`, `hashtags` columns + indexes |
| `src/lib/db/schema/workspaces.ts` | Add `peerRecognitionPointsRequirement` column |
| `src/routes/_protected/workspace.$slug/wall.tsx` | Replace with redirect to `/feed` |
| `src/lib/workspace-points.functions.ts` | Add `peerRecognitionPointsRequirement` to `setPointsPolicy` schema |
| Sidebar/navigation components | Update wall link to feed link |

## Appendix B: Type Definitions

```typescript
// src/lib/types/feed.ts

export type FeedPost = {
  id: string
  postType: PostType
  slug: string
  messageBody: string
  summary: string | null
  publishedAt: string
  sender: FeedPostUser
  recipients: FeedPostRecipient[]
  valueTags: FeedPostValueTag[]
  hashtags: string[]
  media: FeedPostMedia | null
  pointsAttached: number
  reactions: FeedReactionSummary[]
  commentCount: number
  commentPreview: FeedComment[]
  voteCount: number
  userVoted: boolean
  isFeatured: boolean
}

export type FeedPostUser = {
  userId: string
  name: string
  imageUrl: string | null
  department: string | null
  jobTitle: string | null
}

export type FeedPostRecipient = {
  id: string
  name: string
  userId: string | null
  imageUrl: string | null
}

export type FeedPostValueTag = {
  id: string
  name: string
  emoji: string | null
  color: string | null
}

export type FeedPostMedia = {
  url: string
  type: 'image' | 'gif'
  width: number | null
  height: number | null
}

export type FeedReactionSummary = {
  emoji: string
  count: number
  userReacted: boolean
}

export type FeedComment = {
  id: string
  body: string
  userName: string
  userImage: string | null
  userId: string | null
  createdAt: string
}

export type PostType =
  | 'peer_recognition'
  | 'spotlight'
  | 'milestone'
  | 'nomination_winner'
  | 'incentive_completion'

export type FeedAnalytics = {
  totalPosts: number
  totalPointsGiven: number
  activeRecognizers: number
  activeRecipients: number
  avgPostsPerMember: number
  engagementRate: number
  topValues: Array<{ valueId: string; name: string; emoji: string | null; count: number }>
  topRecognizers: Array<{ userId: string; name: string; department: string | null; count: number; pointsGiven: number }>
  topRecognized: Array<{ userId: string; name: string; department: string | null; count: number; pointsReceived: number }>
  departmentBreakdown: Array<{ department: string; count: number }>
  dailyPostCounts: Array<{ date: string; count: number }>
}
```
