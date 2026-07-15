# Feed Redesign Implementation Plan

## Context

The workspace "Wall" page (masonry grid of peer-to-peer nods) is being replaced with a social media-style "Recognition Hub" feed per `knowledge/recognize/07-feed-redesign.md`. The feed will aggregate all recognition types into one reverse-chronological stream with full engagement (reactions, comments, boosts), an inline composer, filtering, search, and sidebar widgets.

Since specs 01-06 (spotlight, milestones, badges, nominations, incentives) aren't implemented yet, the feed will initially display only `peer_recognition` posts using existing data. The schema and UI will be ready for other post types when those features are built.

---

## Phase 1: Schema Migration

Add new columns/indexes to `nods` and the `postTypeEnum`. Zero UI changes — existing wall continues to work.

- Add `postTypeEnum` to `src/lib/db/schema/enums.ts`
- Add columns to `nods` in `src/lib/db/schema/nods.ts`: `postType`, `mediaUrl`, `mediaType`, `hashtags`, `metadata`, `pinnedUntil`, `approvalStatus`, `approvedByMemberId`, `reactionCount`, `commentCount`, `boostCount`, `boostPointsTotal`
- Add indexes: `post_type`, `pinned_until`, `approval_status`, compound cursor `(workspaceId, publishedAt, id)`, GIN on `hashtags`
- Generate migration via `db:generate`, push with `db:push`
- Backfill: set all existing nods to `postType = 'peer_recognition'`, populate denormalized counts from engagement tables

**Verify:** Existing wall page works unchanged. New columns exist with correct defaults.

---

## Phase 2: Core Feed Server Functions

Create `src/lib/workspace-feed.functions.ts` with the primary read endpoints.

- **`getFeedPosts`** — cursor-based pagination `(publishedAt, id)`, filters (postType, valueId, memberId, department, timeRange, search), pinned-first ordering. Batch-loads value tags, sender/recipient info, current user's reactions/boost status. Returns `{ pinned, items, nextCursor }`
- **`getNewPostsCount`** — count of posts published since a given timestamp (for polling banner)
- Follow existing patterns from `getWorkspaceWallNods` (batch-loading, `requireWorkspaceMember` auth)

**Verify:** Functions return correctly shaped data when called directly.

---

## Phase 3: Feed Route and Card UI

Create the feed page, basic card components, filter bar, and navigation update.

- Create route `src/routes/_protected/workspace.$slug/feed.tsx` with cursor-based infinite scroll, search params for filters
- Create `src/components/workspace/feed/`:
  - `feed-card.tsx` — shared card shell (header, body slot, value tags, engagement bar)
  - `feed-card-peer.tsx` — peer recognition body (message truncated at 280 chars, media, points badge)
  - `engagement-bar.tsx` — read-only display of reaction/comment/boost counts
  - `feed-filter-bar.tsx` — post type pills, value/person/department/time dropdowns, active filter chips synced to URL params
  - `new-posts-banner.tsx` — sticky "N new posts" banner (30s polling)
- Update `workspace-sidebar.tsx`: rename Wall → Feed, update route
- Add redirect from `/wall` to `/feed` in `wall.tsx`
- Create placeholder `feed.$postId.tsx`, redirect `nods.$nodId` to it

**Verify:** Feed page renders peer recognition posts, infinite scroll works, filters work, old `/wall` URL redirects.

---

## Phase 4: Inline Composer

Replace the separate `/nods/new` route with an inline composer at the top of the feed.

- Add **`createFeedPost`** to `workspace-feed.functions.ts` — validates recipients, extracts hashtags, handles points, rate limits (10/hr, 30/day)
- Create `src/components/workspace/feed/feed-composer.tsx` — collapsed/expanded states, recipient picker (reuse existing `MemberPicker`), value tag selector, points input, media URL input, schedule picker
- Mobile: FAB in bottom-right opens composer as a bottom sheet
- On success: collapse, invalidate feed cache, new post appears at top

**Verify:** Can create a recognition from the feed page, points transfer works, hashtags extracted, mobile FAB works.

---

## Phase 5: Full Engagement (Reactions, Comments, Boosts)

Make the engagement bar interactive with mutations and optimistic updates.

- Add server functions: `toggleFeedReaction`, `getReactionDetails`, `addFeedComment`, `deleteFeedComment`, `getFeedComments`, `boostPost`, `removeBoost`
- All mutations update denormalized counts in a transaction
- Update `engagement-bar.tsx`: clickable reactions with optimistic updates, emoji picker (8 curated emojis), hover tooltips with reactor names
- Create `comment-section.tsx`: expandable, paginated comments, add/delete
- Create `boost-popover.tsx`: points input, allowance validation, undo
- Share button: copy URL + toast
- Update `feed.$postId.tsx`: full detail view with 15s comment/reaction polling

**Verify:** React/unreact, comment CRUD, boost/unboost all work with correct point transfers. Counts stay accurate.

---

## Phase 6: Admin Controls and Moderation

Add admin and owner actions on feed cards.

- Add server functions: `pinPost`, `unpinPost`, `deleteFeedPost`, `updateFeedPost` (15-min edit window), `reportPost`, `featureAsSpotlight`
- Create `card-admin-menu.tsx`: three-dot menu with Pin (duration picker), Unpin, Feature, Delete (confirmation)
- Create `card-owner-menu.tsx`: Edit (within 15 min), Delete (confirmation)
- Report dialog: reason selector + details text
- Integrate menus into `feed-card.tsx`

**Verify:** Admins can pin/unpin/delete/feature. Owners can edit/delete. Pinned posts appear at top. Reports create content flags.

---

## Phase 7: Sidebar Widgets, Search, and Polish

Final layer: sidebar, search, performance, mobile polish.

- Add server functions: `searchFeed`, `getFeedStats`, `getTrendingValues`, `getTrendingHashtags`
- Create `feed-sidebar.tsx`: leaderboard widget (reuse `getWorkspaceLeaderboard`), trending values, quick stats. Hidden on mobile.
- Two-column layout on desktop (feed + sidebar)
- Search: magnifying glass expands to input, results replace feed with same card layout
- Create `skeleton-card.tsx` for loading states
- TanStack Query cache tuning per spec (staleTime 15s feed list, 30s single, etc.)
- Mobile: full-width cards, horizontal-scroll filter bar, tighter padding

**Verify:** Sidebar renders on desktop, hidden on mobile. Search works across messages/names. Skeleton loading shows during fetch.

---

## Deferred (not in any phase)

- Card variants for non-peer post types (spotlight, milestone, badge, etc.) — built when specs 02-06 are implemented
- Virtual scrolling (`@tanstack/react-virtual`)
- WebSocket/SSE real-time
- GIF picker (Giphy/Tenor API)
- Feed analytics dashboard
- Moderation queue page
- Mobile bottom nav with feed badge dot
- Feature flag rollout system

---

## Phase Dependencies

```
Phase 1 (Schema)
    ↓
Phase 2 (Server Functions)
    ↓
Phase 3 (Feed Route + Cards)
   ↙ ↘
Phase 4    Phase 5
(Composer)  (Engagement)
   ↘ ↙
Phase 6 (Admin Controls)
    ↓
Phase 7 (Sidebar + Search + Polish)
```

Phases 4 and 5 are independent — can be done in either order.
