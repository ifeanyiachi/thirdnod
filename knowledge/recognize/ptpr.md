# Peer-to-Peer Recognition — Phased Implementation Plan

> Spec: `knowledge/recognize/01-peer-to-peer-recognition.md`
> Status: Partially implemented | Last audited: 2026-07-13

---

## Current State Audit

Before defining phases, here is what exists and what is missing — verified against the live codebase.

### Already Built

| Area | Details |
|------|---------|
| **Database schema** | `postTypeEnum` (8 values including `peer_recognition`), `mediaUrl`, `mediaType`, `hashtags` columns on `nods` table, GIN index on hashtags, `post_type` index, feed cursor composite index. `nodReactions`, `nodResponses`, `nodValueTags`, `recognitionVotes`, `pointsTransactions` tables all exist. |
| **Feed route** | `workspace.$slug/feed.tsx` with loader (getFeedPosts, listValues, getWorkspaceMembers, getMyPoints), search params (type, valueId, time, q), two-column layout, infinite scroll. |
| **Wall redirect** | `workspace.$slug/wall.tsx` redirects to `/feed`. |
| **Feed server functions** | `getFeedPosts` (cursor-based), `createFeedPost`, `getFeedPost`, `deleteFeedPost`, `updateFeedPost` (15-min edit window), `toggleFeedReaction`, `addFeedComment`, `deleteFeedComment`, `getFeedComments`, `boostFeedPost`, `removeFeedBoost`, `pinFeedPost`, `unpinFeedPost`, `reportFeedPost`, `getNewPostsCount`, `getTrendingValues`, `getFeedStats`. |
| **Feed components** | `feed-card.tsx`, `feed-card-peer.tsx`, `feed-composer.tsx`, `feed-filter-bar.tsx`, `feed-sidebar.tsx`, `engagement-bar.tsx`, `reaction-picker.tsx`, `boost-popover.tsx`, `comment-section.tsx`, `card-menu.tsx`, `report-dialog.tsx`, `edit-post-dialog.tsx`, `skeleton-card.tsx`, `new-posts-banner.tsx`. |
| **Points system** | `awardPoints()` service, `getMyPoints`, `getPointsLedger`, `setPointsPolicy`, `adjustPoints`. Points transfer on post creation and boost. |
| **Values system** | Full CRUD: `listValues`, `createValue`, `updateValue`, `archiveValue`, `reorderValues`. Value tagging on posts via `nodValueTags`. |
| **Votes system** | `voteOnRecognition`, `unvoteRecognition`, `getRecognitionVoters`. Three cost modes (allowance, free_capped, free). |
| **Sidebar navigation** | Feed link at `/feed` (key: `wall`), visibility gated by `allowPublicWall`. |
| **Upload infrastructure** | R2 uploads with Sharp optimization, rate limiting (20/5min), concurrency control. Functions for photos, audio, images — but no feed-specific media upload. |
| **Auth helpers** | `requireWorkspaceMember`, `requireWorkspaceAdmin`, `requireWorkspaceManager` with session + workspace + member resolution. |
| **Notification schema** | `notifications` and `notification_preferences` tables exist with rich type enum. |
| **Flag/report system** | `reportFeedPost` function and `report-dialog.tsx` component. `flagReasonEnum` exists. |

### Missing / Incomplete

| Area | Gap | Spec Reference |
|------|-----|----------------|
| **`peerRecognitionPointsRequirement`** | Column does NOT exist on `workspaces` table. No `pointsRequirementEnum` enum. The composer always shows points as optional — no required/disabled modes. | Spec 3.1, 6.2 |
| **`mediaWidth` / `mediaHeight`** | Columns do NOT exist on `nods` table. Media dimensions are not tracked. | Spec 3.1 |
| **`uploadFeedMedia`** | No feed-specific upload function. The composer currently has no image/GIF upload capability. | Spec 4.12 |
| **Image/GIF attachment in composer** | Composer UI has no media upload buttons, preview, or remove functionality. | Spec 5.3 |
| **GIF support** | No GIF handling anywhere. Only image optimization exists (Sharp converts to WebP). GIFs need passthrough (no re-encoding). | Spec 5.3 |
| **`hideFeedPost`** | No admin hide/unhide function. `hiddenFromWall` column exists but no server function to toggle it from the feed. The card menu has delete but not hide. | Spec 4.5 |
| **`getFeedAnalytics`** | No analytics server function. No analytics UI. | Spec 4.13, 8.4 |
| **In-app notifications** | Schema exists but **no functions** write to or read from the `notifications` table. No `sendNotification`, no notification inbox, no notification bell. Only email notifications exist (via `sendWorkspaceNodEmail`). | Spec 7 |
| **Notification preferences UI** | `notification_preferences` table exists but no settings UI or server functions to manage preferences. | Spec 7.3 |
| **Hashtag click-to-filter** | Hashtags are extracted and stored but clicking a hashtag in a post does not filter the feed. | Spec 5.4 |
| **Advanced filter popover** | Filter bar has type pills, time, search, and value chips — but no sender/recipient person filter, no department filter, no hashtag filter input, no post type checkboxes in an advanced popover. | Spec 5.7 |
| **Points requirement admin setting** | Workspace settings page has no "Peer Recognition Points" section for the `peerRecognitionPointsRequirement` dropdown. | Spec 8.2 |
| **Rate limiting on feed actions** | No per-action rate limits (20 posts/day, 30 comments/hour, 20 reactions/min, 10 uploads/day). Upload functions have a global rate limit but feed-specific limits are absent. | Spec 9.4 |
| **Popular sort** | Filter bar has no popular/recent sort toggle. `getFeedPosts` may not support popularity-based ordering. | Spec 5.7 |
| **Mobile bottom sheets** | Spec calls for bottom sheet patterns on mobile for recipient picker, emoji picker, and advanced filters. Current implementation likely uses dropdowns/popovers on all viewports. | Spec 5.9 |
| **Moderation log** | No moderation action logging in the `customization` JSONB field. | Spec 8.1 |
| **Email digest for comments** | Spec mentions batching comment emails (future/v1 sends individual). Current state: no comment email at all since in-app notifications aren't implemented. | Spec 7.4 |
| **Self-recognition UI prevention** | Server blocks self-recognition, but spec requires the recipient picker UI to exclude the current user from the member list. Need to verify this is implemented. | Spec 9.1 |

---

## Phase Plan

### Phase 1: Media Attachments (Image & GIF Upload)

**Goal:** Members can attach images and GIFs to feed posts.

**Why first:** This is the most user-visible missing feature and has zero dependencies on other gaps. It enhances every post going forward.

#### 1A: Schema & Server

**Files to modify:**
- `src/lib/db/schema/nods.ts` — add `mediaWidth` (integer) and `mediaHeight` (integer) columns
- `src/lib/db/schema/enums.ts` — verify `mediaType` column type; currently `varchar(20)`, spec wants a `mediaTypeEnum`. Decide: keep varchar (simpler, already works) or add enum. **Recommendation:** keep varchar since the column already exists and stores values fine.
- `src/lib/upload.functions.ts` — add `uploadFeedMedia` server function

**`uploadFeedMedia` implementation:**
```
Input: FormData with file + type ('image' | 'gif')
1. requireWorkspaceMember(slug)
2. Rate limit: 10 media uploads per member per day (COUNT media uploads in points_transactions or a separate counter — simplest: count nods with mediaUrl in last 24h by this sender)
3. Validate file:
   - image: max 5MB, types: image/jpeg, image/png, image/webp
   - gif: max 10MB, type: image/gif
4. If image (not gif): optimizeImage() — resize max 1200px width, WebP, quality 80
5. If gif: passthrough (no Sharp processing — Sharp would flatten animation frames)
6. Upload to R2: key = `workspaces/{workspaceId}/feed/{uuid}.{ext}`
7. Extract dimensions: Sharp metadata for images, or parse GIF header for gifs
8. Return { url, type, width, height }
```

**`createFeedPost` modification:**
- Accept `mediaWidth` and `mediaHeight` in the schema (already accepts `mediaUrl` and `mediaType`)
- Store dimensions in the new columns

**Migration:**
- `pnpm db:generate` after adding columns
- `pnpm db:migrate` to apply

**Estimated scope:** ~150 lines server code, 1 migration

#### 1B: Composer UI

**Files to modify:**
- `src/components/workspace/feed/feed-composer.tsx` — add media upload buttons, preview, remove

**Implementation:**
1. Add "Image" and "GIF" icon buttons to the composer action row (below the textarea, alongside the Post button)
2. Image button: opens file picker (accept: image/jpeg, image/png, image/webp, max 5MB)
3. GIF button: opens file picker (accept: image/gif, max 10MB)
4. On file select: call `uploadFeedMedia`, show upload progress indicator
5. On success: show media preview thumbnail with an X button to remove
6. On remove: clear the media state (the R2 object stays — orphan cleanup is a future concern)
7. Pass `mediaUrl`, `mediaType`, `mediaWidth`, `mediaHeight` to `createFeedPost`
8. Client-side file size validation before upload attempt

**Files to modify:**
- `src/components/workspace/feed/feed-card-peer.tsx` — render media in post body

**Implementation:**
1. If `media` exists on the post, render below the message body
2. Images: `<img>` with `max-width: 100%`, rounded corners, aspect ratio from width/height
3. GIFs: same as images but with `autoplay` consideration (autoplay on desktop, tap-to-play on mobile via Intersection Observer or `prefers-reduced-motion`)
4. Click to open lightbox/fullscreen view (optional for v1 — can just enlarge inline)

**Estimated scope:** ~200 lines UI code

#### 1C: Verification

- [ ] Image upload works end-to-end (select file -> preview -> post -> visible in feed)
- [ ] GIF upload works end-to-end (animated GIF plays inline)
- [ ] File size validation rejects oversized files with clear error
- [ ] File type validation rejects unsupported formats
- [ ] Media dimensions stored correctly in database
- [ ] Media removal before posting works
- [ ] Feed post card renders media with correct aspect ratio
- [ ] Mobile: media fills card width, loads efficiently

---

### Phase 2: Points Requirement Configuration

**Goal:** Admins can configure whether points are required, optional, or disabled for peer recognition posts.

**Why second:** This is a foundational admin control that affects how the composer behaves. Small scope, high value for B2B customization.

#### 2A: Schema & Server

**Files to create/modify:**
- `src/lib/db/schema/enums.ts` — add `pointsRequirementEnum` (`required`, `optional`, `disabled`)
- `src/lib/db/schema/workspaces.ts` — add `peerRecognitionPointsRequirement` column (default `'optional'`)
- `src/lib/workspace-points.functions.ts` — add `peerRecognitionPointsRequirement` to `setPointsPolicy` Zod schema
- `src/lib/workspace-feed.functions.ts` — update `createFeedPost` to enforce the requirement:
  - `'required'`: reject if `pointsToSend` is 0 or missing
  - `'disabled'`: ignore `pointsToSend`, force to 0
  - `'optional'`: current behavior (no change)

**Migration:** 1 new enum + 1 new column on workspaces

**Estimated scope:** ~50 lines server code, 1 migration

#### 2B: Admin Settings UI

**Files to modify:**
- `src/components/workspace/settings/economy-settings.tsx` (or equivalent points/economy settings component) — add a "Peer Recognition Points" dropdown with three options: Required / Optional / Disabled

**Estimated scope:** ~30 lines UI code

#### 2C: Composer UI

**Files to modify:**
- `src/components/workspace/feed/feed-composer.tsx` — conditionally render points input based on workspace setting:
  - `'required'`: show points input with `min={1}`, required indicator, helper text "Points are required"
  - `'optional'`: current behavior (show with default 0)
  - `'disabled'`: hide points input entirely
  - When `'required'` and allowance is 0: show blocking message "Your allowance resets on [date]", disable Post button

**Need:** The workspace `peerRecognitionPointsRequirement` value must be available in the feed route loader. Check if the workspace object already flows through — it does via `requireWorkspaceMember` which returns the full workspace, and the feed loader already calls `getMyPoints` which could include this setting.

**Estimated scope:** ~40 lines UI code

#### 2D: Verification

- [ ] Admin can change the setting in workspace settings
- [ ] `'required'` mode: composer requires points > 0, Post disabled without points
- [ ] `'required'` mode + 0 allowance: shows blocking message, cannot post
- [ ] `'disabled'` mode: points input hidden, posts created with 0 points
- [ ] `'optional'` mode: current behavior unchanged
- [ ] Server rejects posts that violate the requirement

---

### Phase 3: Feed Moderation (Admin Hide/Unhide)

**Goal:** Admins can hide posts from the feed without deleting them, and unhide them later.

**Why third:** Moderation is essential for a B2B product. Delete already works; hide is the missing non-destructive option. Small scope.

#### 3A: Server

**Files to modify:**
- `src/lib/workspace-feed.functions.ts` — add `hideFeedPost` and `unhideFeedPost` server functions

**`hideFeedPost`:**
```
Input: { slug, postId, reason? }
1. requireWorkspaceAdmin(slug)
2. Fetch nod, verify workspace match
3. Set hiddenFromWall = true
4. Append moderation action to customization JSONB:
   customization.moderation.actions.push({ action: 'hidden', reason, by: member.id, at: now() })
5. Return { success: true }
```

**`unhideFeedPost`:**
```
Input: { slug, postId }
1. requireWorkspaceAdmin(slug)
2. Set hiddenFromWall = false
3. Append moderation action: { action: 'unhidden', by: member.id, at: now() }
4. Return { success: true }
```

**Estimated scope:** ~60 lines server code

#### 3B: Card Menu UI

**Files to modify:**
- `src/components/workspace/feed/card-menu.tsx` — add "Hide from feed" / "Unhide" menu item for admins
- Possibly add a confirmation dialog for hide action with optional reason textarea

**Estimated scope:** ~40 lines UI code

#### 3C: Verification

- [ ] Admin sees "Hide from feed" in three-dot menu for any post
- [ ] Hidden post disappears from the feed for all users
- [ ] Admin can unhide the post, it reappears
- [ ] Non-admins do not see hide/unhide options
- [ ] Moderation reason is stored in customization JSONB
- [ ] Post sender's own posts do not show hide option (only admin action)

---

### Phase 4: Advanced Filters & Sort

**Goal:** Full filter bar with popular sort, sender/recipient person filter, department filter, hashtag click-to-filter, and advanced filter popover.

**Why fourth:** The basic filters work. This phase adds depth for power users and larger workspaces. Moderate scope.

#### 4A: Server Enhancements

**Files to modify:**
- `src/lib/workspace-feed.functions.ts` — update `getFeedPosts` to support:
  - `senderId` filter: WHERE senderId = given UUID
  - `recipientId` filter: JOIN nod_recipients WHERE claimedByUserId = given UUID
  - `department` filter: JOIN workspace_members ON senderId WHERE department = given string
  - `hashtag` filter: WHERE hashtag = ANY(hashtags) (exact match, case-insensitive)
  - `sort: 'popular'` mode: ORDER BY (reactionCount + boostCount + commentCount) DESC, publishedAt DESC
    - These denormalized count columns already exist on the nods table (`reactionCount`, `commentCount`, `boostCount`), so no subqueries needed

**Estimated scope:** ~80 lines server code

#### 4B: Filter Bar UI

**Files to modify:**
- `src/components/workspace/feed/feed-filter-bar.tsx` — add:
  1. **Sort toggle**: "Recent" / "Popular" toggle buttons (using existing pill/button pattern)
  2. **Advanced filters popover**: accessible via a "Filters" button. Contains:
     - Person filter (uses existing `MemberPicker` component) with a toggle for "Sender" / "Recipient"
     - Department dropdown (populated from workspace members' distinct departments)
     - Hashtag text input
     - "Apply" and "Clear all" buttons
  3. **Active filter chips**: show removable chips below the filter bar for each active filter
  4. **Hashtag links**: make hashtags in `feed-card-peer.tsx` clickable — clicking sets the hashtag search param

**Files to modify:**
- `src/components/workspace/feed/feed-card-peer.tsx` — wrap hashtags in clickable links that navigate with `?hashtag=<tag>` search param
- `src/routes/_protected/workspace.$slug/feed.tsx` — add `senderId`, `recipientId`, `department`, `hashtag`, `sort` to `validateSearch` and pass to loader

**Estimated scope:** ~200 lines UI code

#### 4C: Verification

- [ ] Sort toggle switches between recent and popular ordering
- [ ] Popular sort orders by engagement (reaction + boost + comment count)
- [ ] Person filter (sender) shows only posts from selected member
- [ ] Person filter (recipient) shows only posts recognizing selected member
- [ ] Department filter shows only posts from senders in that department
- [ ] Hashtag filter shows only posts containing that exact hashtag
- [ ] Clicking a hashtag in a post card filters the feed
- [ ] Active filters show as removable chips
- [ ] "Clear all" removes all filters and resets to default
- [ ] All filters are persisted in URL search params (shareable URLs)
- [ ] Filters compose correctly (e.g. value + time + department together)

---

### Phase 5: In-App Notification System

**Goal:** Users receive in-app notifications for recognition events and can view them in a notification inbox.

**Why fifth:** This is a cross-cutting feature that multiple Recognize products will use. It's the most complex phase and benefits from having the feed fully functional first. The database schema is ready — this phase implements the write and read paths.

#### 5A: Notification Server Functions

**Files to create:**
- `src/lib/notification.functions.ts` — all notification server functions

**Functions to implement:**

1. **`createNotification`** (internal helper, not a server function):
   ```
   Input: { userId, type, title, body, data? }
   1. Check notification_preferences: is inAppEnabled for this event type? (default true if no row)
   2. If enabled: INSERT into notifications
   3. Return notification or null
   ```

2. **`getNotifications`** (GET server function):
   ```
   Input: { cursor?, limit? }
   1. ensureSession()
   2. SELECT from notifications WHERE userId = session.user.id
      ORDER BY createdAt DESC, cursor-based pagination
   3. Return { items[], nextCursor, hasMore, unreadCount }
   ```

3. **`markNotificationRead`** (POST):
   ```
   Input: { notificationId }
   1. UPDATE notifications SET isRead = true, readAt = now()
      WHERE id = notificationId AND userId = session.user.id
   ```

4. **`markAllNotificationsRead`** (POST):
   ```
   UPDATE notifications SET isRead = true, readAt = now()
   WHERE userId = session.user.id AND isRead = false
   ```

5. **`getUnreadCount`** (GET):
   ```
   SELECT COUNT(*) FROM notifications
   WHERE userId = session.user.id AND isRead = false
   ```

6. **`getNotificationPreferences`** (GET):
   ```
   Return all rows from notification_preferences for current user.
   Merge with default preferences for any missing event types.
   ```

7. **`updateNotificationPreference`** (POST):
   ```
   Input: { eventType, inAppEnabled?, emailEnabled? }
   UPSERT into notification_preferences.
   ```

**Estimated scope:** ~250 lines server code

#### 5B: Notification Triggers

**Files to modify:**
- `src/lib/workspace-feed.functions.ts` — add notification calls after:
  - `createFeedPost`: notify recipient with type `recognition_received` + `points_received` if points > 0
  - `toggleFeedReaction` (on add): notify post sender with type `reaction`
  - `addFeedComment`: notify post sender with type `response`
  - `boostFeedPost`: notify post sender with type `points_voted`

**Pattern:** Fire notifications outside the main transaction (non-blocking). Wrap in try/catch so notification failures don't break the primary action.

**Deduplication for reactions:** If multiple reactions on the same post within 5 minutes, batch into one notification: "[User1], [User2], and 3 others reacted to your recognition". Implementation: before inserting a reaction notification, check if an unread reaction notification for the same nodId exists within 5 minutes — if so, update its title/body instead of creating a new one.

**Estimated scope:** ~100 lines across modified files

#### 5C: Notification UI

**Files to create:**
- `src/components/notification-bell.tsx` — bell icon in the app header with unread badge count. Clicking opens a dropdown/popover with notification list.
- `src/components/notification-list.tsx` — scrollable notification list with infinite scroll. Each item shows icon (by type), title, body preview, time ago, read/unread indicator. Clicking a notification marks it read and navigates to the relevant content (feed post, etc.).
- `src/routes/_protected/notifications.tsx` — full-page notification inbox (optional, linked from the bell dropdown "View all")

**Files to modify:**
- `src/components/layout/app-shell.tsx` — add `NotificationBell` to the header/top bar
- `src/routes/_protected/settings.tsx` — add "Notifications" section with preference toggles (per event type, in-app and email toggles)

**Polling strategy:** Poll `getUnreadCount` every 60 seconds. Use TanStack Query with `refetchInterval: 60000`. The notification dropdown fetches the full list on open.

**Estimated scope:** ~350 lines UI code

#### 5D: Verification

- [ ] Recognition recipient receives in-app notification on new post
- [ ] Points notification fires when points are attached
- [ ] Reaction notification fires (with batching within 5-min window)
- [ ] Comment notification fires to post sender
- [ ] Boost notification fires to post sender
- [ ] Notification bell shows correct unread count
- [ ] Clicking bell opens notification dropdown with recent notifications
- [ ] Clicking a notification navigates to the feed post
- [ ] "Mark all read" clears unread count
- [ ] Notification preferences page shows all event types with toggles
- [ ] Disabling an event type prevents that notification from being created
- [ ] Self-actions do not generate notifications (e.g., commenting on your own post)
- [ ] Notifications do not fire for hidden or deleted posts

---

### Phase 6: Recognition Analytics Dashboard

**Goal:** Admins see recognition metrics — who is recognizing, who is being recognized, which values are trending, department breakdown, and engagement trends.

**Why sixth:** Analytics require a healthy feed with real data to be meaningful. All prior phases feed into making analytics useful.

#### 6A: Server

**Files to modify:**
- `src/lib/workspace-feed.functions.ts` — add `getFeedAnalytics` server function

**`getFeedAnalytics` implementation:**
```
Input: { slug, time: 'week' | 'month' | 'quarter' | 'year' }
1. requireWorkspaceAdmin(slug) — or requireWorkspaceManager for read-only access
2. Compute date range from time param
3. Run aggregation queries (can be parallelized):
   a. totalPosts: COUNT nods WHERE workspaceId AND postType='peer_recognition' AND publishedAt in range
   b. totalPointsGiven: SUM from points_transactions WHERE type='given' AND createdAt in range
   c. activeRecognizers: COUNT DISTINCT senderId
   d. activeRecipients: COUNT DISTINCT claimedByUserId from nod_recipients JOIN nods
   e. avgPostsPerMember: totalPosts / active member count
   f. topValues: GROUP BY workspace_value from nod_value_tags, COUNT, ORDER BY count DESC, LIMIT 10
   g. topRecognizers: GROUP BY senderId, COUNT, JOIN users for name, LIMIT 10
   h. topRecognized: GROUP BY recipient, COUNT, JOIN users for name, LIMIT 10
   i. departmentBreakdown: GROUP BY member.department from workspace_members JOIN nods on senderId
   j. engagementRate: (DISTINCT users who posted, reacted, commented, or voted) / total active members
   k. dailyPostCounts: GROUP BY DATE(publishedAt), COUNT — for chart data
4. Return FeedAnalytics object
```

**Estimated scope:** ~200 lines server code (mostly SQL aggregations)

#### 6B: Analytics UI

**Files to create:**
- `src/routes/_protected/workspace.$slug/insights.tsx` — or add a "Recognition" tab to the existing insights page if one exists
- `src/components/workspace/analytics/recognition-summary.tsx` — top row of stat cards (total posts, recognizers, recipients, points, engagement rate)
- `src/components/workspace/analytics/recognition-charts.tsx` — line chart (daily trend), bar chart (values distribution), bar chart (department breakdown)

**Charting:** Use a lightweight chart library already in the project, or use Recharts (common with React). If no chart library exists, use simple CSS-based bar charts for v1 to avoid adding a dependency. Alternatively, use the `dataviz` skill patterns for accessible, theme-aware charts.

**Layout:**
```
+--------------------------------------------------+
| Recognition Analytics          [Week v] [Month v] |
+--------------------------------------------------+
| [Total Posts] [Recognizers] [Recipients] [Points] |
| [Engagement Rate]                                 |
+--------------------------------------------------+
| [Daily Recognition Trend — line chart]            |
+--------------------------------------------------+
| [Value Distribution]    | [Department Breakdown]  |
| (horizontal bar chart)  | (horizontal bar chart)  |
+--------------------------------------------------+
| [Top Recognizers — table] | [Top Recognized — table]|
+--------------------------------------------------+
```

**Estimated scope:** ~300 lines UI code

#### 6C: Verification

- [ ] Analytics page loads for admins and managers
- [ ] Non-admin members cannot access analytics
- [ ] Time range selector (week/month/quarter/year) changes all metrics
- [ ] Total posts count is accurate for the selected period
- [ ] Top values list matches actual tagging data
- [ ] Top recognizers and recognized lists show correct rankings
- [ ] Department breakdown reflects sender departments
- [ ] Engagement rate calculation is correct (participants / total members)
- [ ] Daily trend chart renders correctly with date axis
- [ ] Zero-data state (new workspace) shows empty state, not errors

---

### Phase 7: Rate Limiting & Edge Case Hardening

**Goal:** Add per-action rate limits, strengthen validation, and handle edge cases defined in the spec.

**Why last:** The feature is fully functional after Phase 6. This phase hardens it for production scale and abuse prevention.

#### 7A: Rate Limits

**Files to modify:**
- `src/lib/workspace-feed.functions.ts` — add rate limit checks to:

| Function | Limit | Check Method |
|----------|-------|-------------|
| `createFeedPost` | 20 posts per member per day | COUNT nods WHERE senderId AND publishedAt > 24h ago |
| `addFeedComment` | 30 comments per member per hour | COUNT nod_responses WHERE userId AND createdAt > 1h ago |
| `toggleFeedReaction` | 20 reactions per member per minute | COUNT nod_reactions WHERE userId AND createdAt > 1min ago |
| `uploadFeedMedia` | 10 uploads per member per day | COUNT nods WHERE senderId AND mediaUrl IS NOT NULL AND publishedAt > 24h ago |

**Pattern:** Simple COUNT queries with time window. Throw a 429-equivalent error with message: "You've reached the limit for [action]. Please try again later." Include retry-after hint if possible.

**Create a shared helper:**
```typescript
async function checkRateLimit(opts: {
  table: PgTable, where: SQL, limit: number, windowLabel: string
}): Promise<void>
```

**Estimated scope:** ~80 lines server code

#### 7B: Validation Hardening

**Files to modify:**
- `src/lib/workspace-feed.functions.ts`:
  - `createFeedPost`: validate `mediaUrl` + `mediaType` are both present or both absent
  - `createFeedPost`: validate `valueIds` are active values in the workspace (already partially done — verify)
  - `createFeedPost`: whitespace-only message rejection (`.trim()` before length check)
  - `addFeedComment`: whitespace-only body rejection
  - Hashtag extraction: cap at 10, normalize to lowercase, deduplicate

- `src/components/workspace/feed/feed-composer.tsx`:
  - Verify recipient picker excludes current user (self-recognition UI prevention)
  - Add character count display for message textarea (X/5000)
  - Add character count for comment input (X/2000)

**Estimated scope:** ~50 lines

#### 7C: Verification

- [ ] Posting > 20 times in a day returns rate limit error with clear message
- [ ] Commenting > 30 times in an hour returns rate limit error
- [ ] Reacting > 20 times in a minute returns rate limit error
- [ ] Uploading > 10 media files in a day returns rate limit error
- [ ] Whitespace-only messages are rejected
- [ ] Whitespace-only comments are rejected
- [ ] Hashtags are capped at 10 per post
- [ ] Hashtags are normalized to lowercase
- [ ] Duplicate hashtags are removed
- [ ] More than 5 value tags are rejected
- [ ] Current user is not shown in the recipient picker
- [ ] mediaUrl without mediaType is rejected (and vice versa)

---

## Phase Summary

| Phase | Scope | New Files | Modified Files | Estimated Lines |
|-------|-------|-----------|---------------|----------------|
| 1: Media Attachments | Image/GIF upload for feed posts | 0 | 4 | ~350 |
| 2: Points Requirement | Admin points config (required/optional/disabled) | 0 | 5 | ~120 |
| 3: Feed Moderation | Admin hide/unhide posts | 0 | 2 | ~100 |
| 4: Advanced Filters | Sort, person/dept/hashtag filters | 0 | 4 | ~280 |
| 5: Notifications | In-app notification system | 3 | 4 | ~700 |
| 6: Analytics Dashboard | Recognition metrics for admins | 3 | 1 | ~500 |
| 7: Rate Limiting | Per-action limits, validation hardening | 0 | 2 | ~130 |

**Total estimated new code:** ~2,180 lines across 7 phases.

---

## Dependencies Between Phases

```
Phase 1 (Media)          — independent, start anytime
Phase 2 (Points Config)  — independent, start anytime
Phase 3 (Moderation)     — independent, start anytime
Phase 4 (Filters)        — independent, start anytime
Phase 5 (Notifications)  — depends on Phase 1-4 being stable (triggers reference all actions)
Phase 6 (Analytics)      — independent of others, but more useful after Phases 1-4 generate data
Phase 7 (Rate Limiting)  — should be last (hardens all existing functions)
```

Phases 1-4 can be done in any order or in parallel. Phase 5 should follow after the core actions are stable. Phase 7 is always last.

---

## Implementation Rules (from CLAUDE.md)

- Each phase requires explicit user approval before starting
- Server functions go in `src/lib/*.functions.ts`, not in route files
- Use `requireWorkspaceMember` / `requireWorkspaceAdmin` for auth
- Points operations use `awardPoints()` from `src/lib/services/points.ts`
- UI uses shadcn/ui + Tailwind CSS v4 + lucide-react icons
- Use `cn()` for className merging
- Run `pnpm typecheck` after each phase to verify no type errors
- Run `pnpm dev` and test in browser before marking a phase complete
- Migrations via `pnpm db:generate` + `pnpm db:push` (dev) or `pnpm db:migrate` (prod)
