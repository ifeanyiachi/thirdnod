# Spotlight Recognition — Phased Implementation Plan

**Spec:** `knowledge/recognize/02-spotlight-recognition.md`
**Status:** Not started
**Last updated:** 2026-07-13

---

## Resolved Decisions

| Question | Decision |
|---|---|
| Audio support in spotlights | No — text + hero image only for v1 |
| Bulk approval actions | No — individual review only |
| Separate "Spotlights" feed tab | No — unified feed, no separate tab |
| Point revocation on delete | No — points are permanent once awarded |
| Spotlight budget vs gift budget | Separate — independent pools |

---

## Current State (what already exists)

**Schema that's already in place:**
- `nods.postType` column with `'spotlight'` in the `postTypeEnum`
- `nods.pinnedUntil` (timestamp) — already used by feed pin/unpin functions
- `nods.approvalStatus` (varchar, not a typed enum — but functional)
- `nods.approvedByMemberId` (FK to workspaceMembers)
- `nods.mediaUrl` / `nods.mediaType` — can hold hero image (no separate `heroImageUrl` column exists, but `mediaUrl` serves the same purpose)
- Feed query (`getFeedPosts`) already supports `postType` filter and sorts pinned posts first
- Pin/unpin functions already exist (`pinFeedPost` / `unpinFeedPost`)
- All three auth tiers: `requireWorkspaceMember`, `requireWorkspaceAdmin`, `requireWorkspaceManager`
- Full notification infrastructure (schema, functions, UI bell)
- `pointsTransactions` table with balance types

**Schema that's missing:**
- `nods.approvalNote` (text) — for rejection reason
- `nods.approvalDecidedAt` (timestamp) — when approval/rejection happened
- `nods.spotlightBadgeId` (uuid, nullable) — placeholder for doc 04
- `nods.pointsPerRecipient` (integer) — denormalized for display
- `nods.pointsDistributionMode` (varchar) — 'each' or 'split'
- `workspace_spotlight_settings` table — per-workspace spotlight config
- New `notificationTypeEnum` values: `spotlight_received`, `spotlight_pending`, `spotlight_approved`, `spotlight_rejected`, `spotlight_published`
- New `pointsTxTypeEnum` values: `spotlight_given`, `spotlight_received`

---

## Project Manager

### Phase tracking

After completing each phase:
1. Run `pnpm typecheck` — must pass with zero errors
2. Run `pnpm lint` — must pass
3. Verify the dev server starts (`pnpm dev` on port 3100) and the new functionality is reachable
4. Summarize: what was done, what was verified, what's left
5. **Stop and wait for explicit user approval before starting the next phase**

### Rollback safety
All schema changes are additive (new columns, new tables, new enum values). No existing data is modified. Each phase is independently deployable.

### File ownership
- Server functions: `src/lib/workspace-spotlight.functions.ts` (new)
- Schema additions: `src/lib/db/schema/nods.ts`, `src/lib/db/schema/teams.ts`, `src/lib/db/schema/enums.ts`
- Routes: `src/routes/_protected/workspace.$slug/spotlights.*.tsx` (new)
- Components: `src/components/workspace/spotlight-*.tsx` (new)
- Existing files touched: `workspace-feed.functions.ts` (feed query), `workspace-analytics.functions.ts` (metrics), settings route, workspace sidebar

---

## Phase 1 — Schema & Core Server Functions

**Goal:** Database ready, spotlight CRUD working at the server layer. No UI yet.

### 1.1 Schema changes

**`src/lib/db/schema/enums.ts`:**
- Add to `notificationTypeEnum`: `spotlight_received`, `spotlight_pending`, `spotlight_approved`, `spotlight_rejected`, `spotlight_published`
- Add to `pointsTxTypeEnum`: `spotlight_given`, `spotlight_received`

**`src/lib/db/schema/nods.ts`:**
- Add columns: `approvalNote` (text), `approvalDecidedAt` (timestamp), `spotlightBadgeId` (uuid nullable), `pointsPerRecipient` (integer), `pointsDistributionMode` (varchar 20)

**`src/lib/db/schema/teams.ts`:**
- Add `workspaceSpotlightSettings` table (per spec section 3.4)

**`src/lib/db/schema/index.ts`:**
- Export `workspaceSpotlightSettings` if not auto-exported via teams.ts barrel

**Migration:**
- Run `pnpm db:generate` then `pnpm db:push` for dev

### 1.2 Server functions — `src/lib/workspace-spotlight.functions.ts`

Implement these functions (see spec sections 4.1–4.12):

- `createSpotlight` — permission check, recipient validation, points validation, budget check, insert nod + recipients + value tags, award points if immediate publish
- `getSpotlightById` — fetch with recipients, value tags, reactions
- `updateSpotlight` — edit drafts/pending only, creator-only
- `publishSpotlight` — manual publish for drafts
- `scheduleSpotlight` — set scheduledAt on a draft
- `handleSpotlightApproval` — admin approve/reject with notification
- `getPendingSpotlights` — admin approval queue data
- `deleteSpotlight` — soft delete, creator or admin
- `getSpotlightSettings` / `updateSpotlightSettings` — settings CRUD
- `pinSpotlight` / `unpinSpotlight` — admin pin control
- Internal helpers: `getOrCreateSettings`, `awardSpotlightPoints`

**Key design notes:**
- Use `nods.mediaUrl` for hero image (existing column) rather than adding a new `heroImageUrl` — avoids unnecessary schema divergence. The `mediaType` column distinguishes image types. Alternatively, add the column as spec suggests if media semantics differ (hero image is always displayed as banner, not inline media). **Decision point: ask user during implementation.**
- `approvalStatus` is already varchar — store 'not_required' / 'pending' / 'approved' / 'rejected' as strings (matches existing pattern)
- Notifications: use `createNotification()` from existing `notification.functions.ts`

### 1.3 Verification

- [ ] `pnpm typecheck` passes
- [ ] `pnpm lint` passes
- [ ] Schema pushed to dev DB without errors
- [ ] Manual test: call `createSpotlight` / `getSpotlightById` from a scratch test file or route loader

---

## Phase 2 — Feed Integration & Spotlight Card

**Goal:** Spotlights appear in the unified feed with distinct visual treatment. Pinned spotlights sort to top.

### 2.1 Feed query update

**`src/lib/workspace-feed.functions.ts`:**
- `getFeedPosts` already handles `postType` filter and pinned sorting — verify it includes spotlight-specific columns (`pointsPerRecipient`, `pointsDistributionMode`, `approvalStatus`) in the select
- Ensure spotlight posts with `status: 'published'` appear alongside `peer_recognition` posts
- The existing pin sort (`pinnedUntil > now()`) already works — no change needed

### 2.2 Spotlight card component

**`src/components/workspace/spotlight-card.tsx`:**
- Hero image banner (16:9, `object-cover`, rounded top)
- "SPOTLIGHT" badge (coral `#c2553a`, star icon, top-right)
- Pinned indicator (pin icon, top-left) when `pinnedUntil > now()`
- Sender info with role badge (Manager/Admin)
- Recipients row — avatar chips, "+N more" if > 5
- Value tags as colored pills
- Points callout: "100 pts each" or "500 pts split among 5"
- Reactions + comments — reuse existing `FeedReactions` / `FeedComments` components

### 2.3 Feed route update

**`src/routes/_protected/workspace.$slug/feed.tsx`:**
- Render `SpotlightCard` when `post.postType === 'spotlight'`, else existing card
- No new routes — spotlights appear inline

### 2.4 Verification

- [ ] Spotlights appear in the feed with correct visual treatment
- [ ] Pinned spotlights sort above other posts
- [ ] Reactions and comments work on spotlight cards
- [ ] Mobile layout is responsive (hero image full-width, recipients scroll)
- [ ] `pnpm typecheck` and `pnpm lint` pass

---

## Phase 3 — Spotlight Composer

**Goal:** Admins and managers can create spotlights via a dedicated composer page.

### 3.1 Composer page

**`src/routes/_protected/workspace.$slug/spotlights.new.tsx`:**
- Route loader: fetch workspace values, workspace members (for recipient picker), spotlight settings
- Gate access: manager+ only. If `managersCanCreate` is false, gate to admin-only

### 3.2 Composer component

**`src/components/workspace/spotlight-composer.tsx`:**
- Recipients: multi-select autocomplete from workspace member directory, avatar chips
- Hero image: click-to-upload (not drag-and-drop on mobile), max 5 MB, preview after upload. Use existing `uploadImage` pipeline (Sharp resize to 1200x630, WebP)
- Message body: TipTap rich text editor (reuse existing P2P composer instance)
- Company values: checkbox pills (max 5)
- Points: number input, budget remaining display, distribution mode toggle (Each/Split) when multiple recipients selected. Hidden when `recognitionMode === 'cash'`
- Pin duration: dropdown (No pin, 1 day, 3 days, 1 week), default from settings
- Schedule: optional date/time picker. Changes primary button to "Schedule Spotlight"
- Primary button label state machine: "Submit for Approval" / "Schedule Spotlight" / "Publish Spotlight"
- Secondary: "Save Draft"

### 3.3 Sidebar nav update

**`src/components/workspace/workspace-sidebar.tsx`:**
- Add "Create Spotlight" link under Main group, visible to manager+ only
- Or: add it as a dropdown option alongside "Send Nod" — decide during implementation

### 3.4 Verification

- [ ] Admin can create and immediately publish a spotlight
- [ ] Manager can create a spotlight (when `managersCanCreate` is true)
- [ ] Manager sees "Submit for Approval" when `requireApproval` is true
- [ ] Scheduled spotlights are saved with `status: 'scheduled'`
- [ ] Hero image uploads and displays correctly
- [ ] Points validation works (budget check, max per spotlight)
- [ ] Mobile composer is usable
- [ ] `pnpm typecheck` and `pnpm lint` pass

---

## Phase 4 — Approval Workflow & Notifications

**Goal:** Admins can review, approve, or reject manager-created spotlights. All notification types fire correctly.

### 4.1 Approval queue page

**`src/routes/_protected/workspace.$slug/spotlights.pending.tsx`:**
- Admin-only route (gated via `beforeLoad`)
- Lists pending spotlights via `getPendingSpotlights`
- Each card shows: creator, recipients, message preview (200 chars), points, hero thumbnail
- Approve button (green), Reject button (red, opens note input)
- Empty state: "No pending spotlights"

### 4.2 Approval card component

**`src/components/workspace/spotlight-approval-card.tsx`:**
- Compact card for the queue
- Approve/reject mutations via `handleSpotlightApproval`

### 4.3 Notifications

Wire up notifications in the server functions (most should already be in Phase 1 code, just need to verify):
- `spotlight_received` — to each recipient on publish (in-app + email)
- `spotlight_published` — to all workspace members on publish (in-app only)
- `spotlight_pending` — to admins when manager submits (in-app + email)
- `spotlight_approved` — to creator on approval (in-app)
- `spotlight_rejected` — to creator on rejection (in-app + email)

### 4.4 Dashboard widget

**`src/routes/_protected/workspace.$slug/dashboard.tsx`:**
- For admins: show "N spotlights pending approval" badge/card linking to the approval queue

### 4.5 Rejected spotlight re-submission

- When a manager opens a rejected spotlight in the composer, show the rejection note (read-only)
- On re-submission, reset `approvalStatus` to `pending`

### 4.6 Verification

- [ ] Manager-created spotlight enters pending status when `requireApproval` is true
- [ ] Admin-created spotlight bypasses approval
- [ ] Approval queue shows pending spotlights with correct data
- [ ] Approve → publishes (or schedules) the spotlight, fires notifications
- [ ] Reject → sets rejection note, notifies creator
- [ ] Rejected spotlight can be edited and resubmitted
- [ ] Dashboard shows pending count for admins
- [ ] `pnpm typecheck` and `pnpm lint` pass

---

## Phase 5 — Settings, Analytics & Cron Jobs

**Goal:** Admins can configure spotlight settings, view spotlight analytics, and cron jobs handle scheduling/unpinning/budget reset.

### 5.1 Settings section

**`src/components/workspace/settings/spotlight-section.tsx`:**
- Add to the settings page as a new section
- Fields (per spec section 8.1): managers can create (toggle), require approval (toggle), default pin duration (select), max points per spotlight (number), monthly spotlight budget (number, nullable), default distribution mode (select)
- Uses `getSpotlightSettings` / `updateSpotlightSettings`

**`src/routes/_protected/workspace.$slug/settings.tsx`:**
- Import and render `SpotlightSection`

### 5.2 Analytics

**`src/lib/workspace-analytics.functions.ts`:**
- Add `getSpotlightAnalytics`: spotlights this month/quarter, top creators, points spent via spotlights
- Add to existing analytics dashboard or insights page

### 5.3 Cron jobs

Three cron endpoints (add to existing cron infrastructure):

1. **Publish scheduled spotlights** — runs every minute, finds spotlights with `status: 'scheduled'` and `scheduledAt <= now()`, publishes them, awards points, fires notifications
2. **Unpin expired spotlights** — runs hourly, clears `pinnedUntil` where it has passed
3. **Reset monthly spotlight budget** — runs first of each month, resets `monthlySpotlightBudgetUsed` to 0

### 5.4 Spotlight detail page

**`src/routes/_protected/workspace.$slug/spotlights.$spotlightId.tsx`:**
- Full-page view of a single spotlight (linked from feed cards and notifications)
- Uses `getSpotlightById` in loader
- Shows all spotlight fields, reactions, comments

### 5.5 Verification

- [ ] Settings page shows spotlight section with all fields
- [ ] Settings changes persist and affect new spotlight creation
- [ ] Analytics dashboard includes spotlight metrics
- [ ] Scheduled spotlights auto-publish at the correct time
- [ ] Expired pins are auto-cleared
- [ ] Monthly budget resets correctly
- [ ] Spotlight detail page renders correctly from feed card link
- [ ] `pnpm typecheck` and `pnpm lint` pass

---

## Phase 6 — Polish & Edge Cases

**Goal:** Handle all edge cases from spec section 10, final QA pass.

### 6.1 Edge case handling

- Spotlight for deactivated recipient: card shows denormalized name, no notifications sent
- Scheduled spotlight when creator loses manager role: still publishes (authorized at creation time)
- Pin collision: multiple pinned spotlights stack correctly (newest first)
- Budget race condition: transaction-level budget check is sufficient for v1
- Rejected spotlight re-submission flow: end-to-end test
- Hero image upload failure: error toast, form state preserved

### 6.2 Email templates

- "You've been spotlighted!" email for `spotlight_received`
- "Your spotlight was returned" email for `spotlight_rejected`

### 6.3 Feed integration polish

- Verify `postType` filter works for spotlights in feed filter bar (if filter bar exists)
- Spotlight card hover/focus states
- Accessibility: alt text on hero image, keyboard navigation

### 6.4 Final QA

- [ ] Full create → approve → publish → appear in feed → react → comment flow
- [ ] Schedule → auto-publish → pin → auto-unpin flow
- [ ] Budget exhaustion → error shown correctly
- [ ] Mobile responsive on all pages (composer, feed card, approval queue, detail)
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test:unit` all pass

---

## Out of Scope (v1)

- Audio messages on spotlights
- Bulk approval actions
- Separate "Spotlights" feed filter tab
- Point revocation on spotlight deletion
- Auto-generated PDF certificates
- Badge catalog (doc 04 dependency — `spotlightBadgeId` is a placeholder)
- Draft cleanup cron (90-day auto-delete)
- `featuredOnWall` → spotlight migration

---

## File Manifest

| File | Action | Phase |
|---|---|---|
| `src/lib/db/schema/enums.ts` | Edit | 1 |
| `src/lib/db/schema/nods.ts` | Edit | 1 |
| `src/lib/db/schema/teams.ts` | Edit | 1 |
| `src/lib/db/schema/index.ts` | Verify export | 1 |
| `src/lib/workspace-spotlight.functions.ts` | Create | 1 |
| `src/lib/workspace-feed.functions.ts` | Edit (select fields) | 2 |
| `src/components/workspace/spotlight-card.tsx` | Create | 2 |
| `src/routes/_protected/workspace.$slug/feed.tsx` | Edit | 2 |
| `src/components/workspace/spotlight-composer.tsx` | Create | 3 |
| `src/routes/_protected/workspace.$slug/spotlights.new.tsx` | Create | 3 |
| `src/components/workspace/workspace-sidebar.tsx` | Edit | 3 |
| `src/components/workspace/spotlight-approval-card.tsx` | Create | 4 |
| `src/routes/_protected/workspace.$slug/spotlights.pending.tsx` | Create | 4 |
| `src/routes/_protected/workspace.$slug/dashboard.tsx` | Edit | 4 |
| `src/components/workspace/settings/spotlight-section.tsx` | Create | 5 |
| `src/routes/_protected/workspace.$slug/settings.tsx` | Edit | 5 |
| `src/lib/workspace-analytics.functions.ts` | Edit | 5 |
| `src/routes/_protected/workspace.$slug/spotlights.$spotlightId.tsx` | Create | 5 |
| `src/routes/api/cron/spotlight-publish.ts` | Create | 5 |
| `src/routes/api/cron/spotlight-unpin.ts` | Create | 5 |
| `src/routes/api/cron/spotlight-budget-reset.ts` | Create | 5 |
