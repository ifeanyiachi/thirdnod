# Thirdnod for Teams — Feature Specification

**Date:** June 8, 2026
**Scope:** Full implementation spec for every feature marked **NEED** or **HAVE IT** in the Teams competitor analysis.
**Companion doc:** `Thirdnod — Teams Feature & Competitor Analysis.md`

This spec is written to be handed to a developer. For each feature it gives: current state in the codebase, the gap to close, data-model changes (Drizzle, matching existing conventions), server functions, UI/UX flow, edge cases, and acceptance criteria.

---

## 0. Current state (what already exists)

More of the team layer is built than the analysis assumed. Confirmed in the codebase:

- **Schema:** `workspaces`, `workspaceMembers` (role, jobTitle, department, workPhone, deliveryAddress, giftBudgetUsed, giftBudgetPeriodStart), `workspaceInvitations`, `workspaceBudgetUsage`. Notes carry a nullable `workspaceId`; orders carry a nullable `workspaceId`.
- **Server functions — `workspace.functions.ts`:** create/update/delete workspace, logo upload, members list, role changes, remove/leave, invite/cancel/resend, accept/decline, join-link generation + domain whitelist + join.
- **Server functions — `workspace-notes.functions.ts`:** `saveWorkspaceNote`, `getWorkspaceWallNotes` (search/time/sort/pagination), `getWorkspaceNote`, `getWorkspaceDashboardStats`, `getWorkspaceLeaderboard`.
- **Reuse-ready primitives:** `noteReactions`, `noteResponses`, `noteTags`, `noteDeliveries` (channels: email/whatsapp/sms/social_media), `giftCardProducts`/`giftCardTransactions`, `orders`/`orderItems`/`payments` (Paystack/Stripe), `notifications`/`notificationPreferences`.

So this spec is partly **finish/extend** (recognition feed, wall, leaderboard, directory, budgets, gift redemption) and partly **net-new** (values, manager structure, donations, milestone automation, analytics, WhatsApp, Slack/Teams).

### Conventions to match

- Server functions: `createServerFn({ method })` + `.inputValidator((d: unknown) => zodSchema.parse(d))` + `.handler(async ({ data }) => {...})`.
- Auth: `ensureSession()` (throws) / `getSession()` (nullable) from `auth.functions.ts`; workspace guard helper `requireWorkspaceMember(slug)` and `requireWorkspaceAdmin(slug)` **already exist** — but `requireWorkspaceMember` is currently **duplicated** in both `workspace.functions.ts` and `workspace-notes.functions.ts`. **Refactor: extract these into a shared `workspace-auth.ts` and add a `requireWorkspaceManager(slug)` variant** so every new function uses one source of truth.
- New column types: `dateOfBirth`/`employmentStartDate` use Drizzle's `date` (import `date` from `drizzle-orm/pg-core` — the schema currently uses only `timestamp`, so this is a new import).
- Scheduled jobs are **net-new infra**: there is no cron today (only `routes/api/{auth,notes,og,webhooks}`). The milestone scan (Feature I) needs a new protected cron route + a Vercel Cron entry (deploy target is Vercel).
- Money: `decimal(10,2)`, integer minor units where noted. Currency from `workspaces.currencyCode` (default NGN).
- New schema files live in `src/lib/db/schema/`, exported from the `index.ts` barrel. New server functions in `src/lib/workspace-<domain>.functions.ts`.
- Migrations: `pnpm db:generate` then `pnpm db:migrate` (not push) for anything shipping to production.

### No-float principle (applies to every money flow below)

Thirdnod does **not** hold customer funds (CBN AML posture). Therefore:

- `workspaces.giftBudget*` and `workspaceBudgetUsage` are an **allowance ledger / spending cap**, not a held cash balance.
- Money moves **at the moment a reward is sent**, through Paystack, charged to the company's payment method (or against a pre-agreed invoice/credit terms) — never pre-collected and parked.
- Rewards are billed at **face value, no markup** (revenue is gift-card provider commission + per-seat subscription).
- This is called out again under each reward feature where the timing matters.

---

## 1. Cross-cutting schema additions

One migration introduces everything the features below need. Grouped here so the developer sees the whole data-model delta at once; each feature section references back to this.

### 1.1 New enums (`enums.ts`)

```typescript
export const milestoneTypeEnum = pgEnum('milestone_type', [
  'birthday',
  'work_anniversary',
])

export const milestoneEventStatusEnum = pgEnum('milestone_event_status', [
  'pending',     // detected, awaiting action
  'auto_posted', // system posted a recognition
  'notified',    // managers/team nudged to recognize
  'completed',   // someone recognized the person
  'skipped',     // opted out / past window
])

export const rewardTypeEnum = pgEnum('reward_type', [
  'gift_card',
  'donation',
  'shop_product',
])

export const donationStatusEnum = pgEnum('donation_status', [
  'pending',
  'completed',
  'failed',
  'refunded',
])

export const integrationTypeEnum = pgEnum('integration_type', [
  'slack',
  'microsoft_teams',
  'whatsapp',
])
```

Extend the existing `notificationTypeEnum` with: `'recognition_received'`, `'recognition_value_tagged'`, `'budget_low'`, `'milestone_upcoming'`, `'reward_redeemed'`.

### 1.2 New columns on existing tables

`workspaceMembers` — add:

```typescript
managerMemberId: uuid('manager_member_id'),            // self-FK → workspaceMembers.id, nullable
dateOfBirth: date('date_of_birth'),                    // for birthday automation (month/day used)
employmentStartDate: date('employment_start_date'),    // for anniversary automation
whatsappOptIn: boolean('whatsapp_opt_in').default(false),
status: varchar('status', { length: 20 }).default('active'), // active | suspended | deactivated
```

Add a self-referential FK on `managerMemberId → workspaceMembers.id` (set null on delete) and an index. `dateOfBirth`/`employmentStartDate` are `date` (no time).

`workspaces` — add:

```typescript
autoCelebrateBirthdays: boolean('auto_celebrate_birthdays').default(false),
autoCelebrateAnniversaries: boolean('auto_celebrate_anniversaries').default(false),
celebrationMode: varchar('celebration_mode', { length: 20 }).default('notify'), // notify | auto_post
allowDonationRewards: boolean('allow_donation_rewards').default(true),
```

`notes` — no new columns; recognition reuses `notes` with `workspaceId` set. (Values link via new join table below.)

### 1.3 New tables

```typescript
// workspace-values.ts
export const workspaceValues = pgTable('workspace_values', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: varchar({ length: 60 }).notNull(),       // e.g. "Customer Obsession"
  description: text(),
  emoji: varchar({ length: 10 }),
  color: varchar({ length: 7 }),                 // hex
  displayOrder: integer('display_order').default(0),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  index('idx_workspace_values_workspace').on(t.workspaceId),
  unique('uq_workspace_value_name').on(t.workspaceId, t.name),
])

// Recognition → value link (a recognition can carry 0..n values)
export const noteValueTags = pgTable('note_value_tags', {
  id: uuid().primaryKey().defaultRandom(),
  noteId: uuid('note_id').notNull()
    .references(() => notes.id, { onDelete: 'cascade' }),
  workspaceValueId: uuid('workspace_value_id').notNull()
    .references(() => workspaceValues.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at').defaultNow(),
}, (t) => [
  unique('uq_note_value').on(t.noteId, t.workspaceValueId),
  index('idx_note_value_tags_value').on(t.workspaceValueId),
])

// milestones.ts — generated celebration events (idempotency + audit)
export const milestoneEvents = pgTable('milestone_events', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  type: milestoneTypeEnum().notNull(),
  eventDate: date('event_date').notNull(),       // the day it falls in the relevant year
  yearsOfService: integer('years_of_service'),   // null for birthdays
  status: milestoneEventStatusEnum().default('pending'),
  noteId: uuid('note_id').references(() => notes.id), // auto-posted recognition, if any
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  unique('uq_milestone_event').on(t.workspaceId, t.memberId, t.type, t.eventDate),
  index('idx_milestone_events_workspace').on(t.workspaceId),
  index('idx_milestone_events_status').on(t.status),
])

// charities.ts — donation targets (global + per-workspace custom)
export const charities = pgTable('charities', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id')              // null = global, available to all
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: varchar({ length: 255 }).notNull(),
  description: text(),
  logoUrl: varchar('logo_url', { length: 500 }),
  countryCode: varchar('country_code', { length: 3 }),
  payoutRef: jsonb('payout_ref'),                // provider/account details for disbursement
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [index('idx_charities_workspace').on(t.workspaceId)])

// donations.ts — a donation made as a reward
export const donations = pgTable('donations', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  charityId: uuid('charity_id').notNull()
    .references(() => charities.id),
  donorMemberId: uuid('donor_member_id').notNull()
    .references(() => workspaceMembers.id),
  noteId: uuid('note_id').references(() => notes.id),
  orderId: uuid('order_id'),                      // links to orders for payment
  amount: decimal({ precision: 10, scale: 2 }).notNull(),
  currencyCode: varchar('currency_code', { length: 3 }).notNull(),
  status: donationStatusEnum().default('pending'),
  externalTxId: varchar('external_tx_id', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  index('idx_donations_workspace').on(t.workspaceId),
  index('idx_donations_note').on(t.noteId),
])

// workspace-integrations.ts — Slack/Teams/WhatsApp connections
export const workspaceIntegrations = pgTable('workspace_integrations', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  type: integrationTypeEnum().notNull(),
  externalTeamId: varchar('external_team_id', { length: 255 }),
  defaultChannelId: varchar('default_channel_id', { length: 255 }),
  accessTokenEnc: text('access_token_enc'),       // encrypted at rest
  config: jsonb().default({}),
  isActive: boolean('is_active').default(true),
  connectedByUserId: uuid('connected_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [
  unique('uq_workspace_integration').on(t.workspaceId, t.type),
  index('idx_workspace_integrations_workspace').on(t.workspaceId),
])
```

Optional (recommended for analytics performance, can defer): denormalized counters on `workspaceMembers` — `recognitionsSentCount`, `recognitionsReceivedCount`, `lastRecognizedAt` — incremented in the same transaction as a recognition. For MVP, compute on read; add counters only if dashboards get slow.

That covers Features A–L. **Points-based recognition (Features M–P) adds the objects in §1.4 below** — together they form one migration.

### 1.4 Points economy & company store additions

These support the configurable points system. Because each team chooses its model (Feature M), points objects **coexist** with the cash budget rather than replacing it.

**New enums (`enums.ts`):**

```typescript
export const recognitionModeEnum = pgEnum('recognition_mode', [
  'cash',    // cash gift-budget only (Features D–F)
  'points',  // points economy only (Features M–P)
  'hybrid',  // both run in parallel
])

export const voteCostModeEnum = pgEnum('vote_cost_mode', [
  'allowance',    // a vote spends 1 pt from the voter's allowance (default)
  'free_capped',  // votes free, capped per recognition
  'free',         // votes free and unlimited
])

export const pointsTxTypeEnum = pgEnum('points_tx_type', [
  'allowance_grant', 'given', 'received',
  'vote_given', 'vote_received',
  'redeemed', 'refund', 'adjustment', 'expired',
])

export const pointsBalanceTypeEnum = pgEnum('points_balance_type', [
  'allowance',   // points to give (reset per period)
  'redeemable',  // points earned (persist until redeemed/expired)
])

export const storeFulfillmentModeEnum = pgEnum('store_fulfillment_mode', [
  'auto',      // redemption fulfils immediately
  'approval',  // admin approves before fulfilment
])

export const storeRedemptionStatusEnum = pgEnum('store_redemption_status', [
  'pending_approval', 'approved', 'fulfilled', 'rejected', 'cancelled',
])
```

Extend `rewardTypeEnum` with `'store_item'`. Extend `notificationTypeEnum` with `'points_received'`, `'points_voted'`, `'allowance_granted'`, `'redemption_status'`.

**New columns — `workspaces`:**

```typescript
recognitionMode: recognitionModeEnum('recognition_mode').default('points'),
pointValue: decimal('point_value', { precision: 10, scale: 2 }), // cash value of 1 pt in currencyCode
monthlyPointsAllowance: integer('monthly_points_allowance').default(0),
voteCostMode: voteCostModeEnum('vote_cost_mode').default('allowance'),
maxVotesPerRecognition: integer('max_votes_per_recognition'),     // used when voteCostMode != 'allowance'
pointsExpireMonths: integer('points_expire_months'),              // null = redeemable points never expire
```

The allowance period reuses the existing `giftBudgetPeriod`.

**New columns — `workspaceMembers`:**

```typescript
pointsAllowanceRemaining: integer('points_allowance_remaining').default(0),
pointsRedeemableBalance: integer('points_redeemable_balance').default(0),
pointsAllowancePeriodStart: timestamp('points_allowance_period_start'),
pointsEarnedLifetime: integer('points_earned_lifetime').default(0), // leaderboards/levels
```

**New tables:**

```typescript
// points-ledger.ts — immutable audit ledger; the denormalized balances on
// workspaceMembers are derived from (and must always reconcile to) this.
export const pointsTransactions = pgTable('points_transactions', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  balanceType: pointsBalanceTypeEnum('balance_type').notNull(),
  type: pointsTxTypeEnum().notNull(),
  points: integer().notNull(),                 // signed: + grant/received, − given/redeemed
  noteId: uuid('note_id').references(() => notes.id),
  refType: varchar('ref_type', { length: 40 }),
  refId: uuid('ref_id'),
  createdAt: timestamp('created_at').defaultNow(),
}, (t) => [
  index('idx_points_tx_workspace').on(t.workspaceId),
  index('idx_points_tx_member').on(t.memberId),
  index('idx_points_tx_member_balance').on(t.memberId, t.balanceType),
])

// recognition-votes.ts — point-bearing votes (distinct from emoji noteReactions)
export const recognitionVotes = pgTable('recognition_votes', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  noteId: uuid('note_id').notNull()
    .references(() => notes.id, { onDelete: 'cascade' }),
  voterMemberId: uuid('voter_member_id').notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  pointsAwarded: integer('points_awarded').default(1),
  createdAt: timestamp('created_at').defaultNow(),
}, (t) => [
  unique('uq_recognition_vote').on(t.noteId, t.voterMemberId),
  index('idx_recognition_votes_note').on(t.noteId),
])

// workspace-store.ts — company-managed catalog priced in points
export const workspaceStoreProducts = pgTable('workspace_store_products', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  name: varchar({ length: 255 }).notNull(),
  description: text(),
  imageUrl: varchar('image_url', { length: 500 }),
  category: varchar({ length: 100 }),
  pointsPrice: integer('points_price').notNull(),
  stockQuantity: integer('stock_quantity'),    // null = unlimited
  fulfillmentMode: storeFulfillmentModeEnum('fulfillment_mode').default('approval'),
  isActive: boolean('is_active').default(true),
  displayOrder: integer('display_order').default(0),
  deletedAt: timestamp('deleted_at'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
}, (t) => [index('idx_workspace_store_products_workspace').on(t.workspaceId)])

export const workspaceStoreRedemptions = pgTable('workspace_store_redemptions', {
  id: uuid().primaryKey().defaultRandom(),
  workspaceId: uuid('workspace_id').notNull()
    .references(() => workspaces.id, { onDelete: 'cascade' }),
  memberId: uuid('member_id').notNull()
    .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
  storeProductId: uuid('store_product_id').notNull()
    .references(() => workspaceStoreProducts.id),
  pointsSpent: integer('points_spent').notNull(),
  status: storeRedemptionStatusEnum().default('pending_approval'),
  fulfillmentNote: text('fulfillment_note'),
  handledByUserId: uuid('handled_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow(),
  fulfilledAt: timestamp('fulfilled_at'),
}, (t) => [
  index('idx_store_redemptions_workspace').on(t.workspaceId),
  index('idx_store_redemptions_member').on(t.memberId),
  index('idx_store_redemptions_status').on(t.status),
])
```

Points→gift-card redemptions reuse `orders`/`payments`/`giftCardTransactions` (with `workspaceId` set, company charged **at redemption** — no float), recorded in `pointsTransactions` as `redeemed`.

---

## 2. Feature A — Peer-to-peer recognition feed (NEED · partly built)

**What this is.** The core loop: any member recognizes any teammate with a short note, optionally tagging company values and attaching a reward. Posts land on the internal wall.

**Current state.** `saveWorkspaceNote` creates a workspace-scoped note; `getWorkspaceWallNotes` renders the feed with search/time/sort/pagination; `noteReactions` and `noteResponses` exist for engagement. A recognition is a `notes` row with `workspaceId` set and `hiddenFromWall=false` within the workspace context.

**Gap to close.** (1) Recognitions need a recipient who is a *member* (not a free-text email) so analytics and budgets work. (2) Value tagging (Feature C). (3) Reward attach (Features D–F). (4) Manager-visibility rules (Feature B). (5) Notifications on receipt.

**Data model.** Reuse `notes` (+ `workspaceId`), `noteRecipients`, `noteValueTags`, `noteReactions`, `noteResponses`. Add a convention: for workspace recognitions, `noteRecipients.claimedByUserId` must resolve to a `workspaceMembers.userId` in the same workspace. No new tables.

**Server functions** (`workspace-notes.functions.ts`, extend):

- `createRecognition({ slug, recipientMemberId, messageBody, summary?, valueIds?[], reward?, customization? })` — `requireWorkspaceMember`. Validates recipient is an active member; rejects self-recognition (configurable); inserts note (`status='published'`, `workspaceId`), recipient row, `noteValueTags`; if `reward` present, runs the reward flow (Features D–F) inside the same DB transaction; writes a `notifications` row (`recognition_received`) for the recipient; fans out delivery (in-app always; email/WhatsApp/Slack per workspace integration + recipient prefs). Returns the created recognition.
- `getRecognitionFeed({ slug, cursor?, filter? })` — extends `getWorkspaceWallNotes` with `valueId`, `department`, `fromMemberId`, `toMemberId` filters and reward badges in the payload.
- `reactToRecognition` / `respondToRecognition` — thin wrappers over existing reaction/response inserts, scoped to workspace membership.

**UX flow.** "Recognize" button (global, in workspace nav) → modal: pick teammate (typeahead over directory), write message, tap one or more value chips, optionally "Add a reward" (gift card / donation / shop item, gated by remaining budget), preview card, Send. Recipient gets in-app + chosen-channel notification; post appears on the wall with value chips and a reward badge.

**Edge cases.** Recipient left the workspace mid-compose → block send with inline error. Reward chosen but budget insufficient → disable Send with reason. Duplicate rapid submits → idempotency key on the client + unique-ish guard. Recognizing yourself → blocked by default, `allowSelfRecognition` could be a later workspace setting.

**Acceptance criteria.** A member can recognize a teammate with 1+ values and an optional in-budget reward in one action; the recipient is notified in-app and via their enabled channels; the post renders on the wall with values and reward badge; analytics counts update.

---

## 3. Feature B — Manager → report recognition & org structure (NEED · light)

**What this is.** Managers can see and recognize their direct reports specifically, and managers/admins get team-scoped views and (optionally) a manager-controlled reward budget.

**Current state.** `workspaceRoleEnum` has `manager`; no reporting relationship exists.

**Data model.** New `workspaceMembers.managerMemberId` (self-FK, §1.2). This yields a one-level org tree (sufficient for MVP; deeper trees are recursive queries on the same column).

**Server functions** (`workspace.functions.ts`, extend; new `workspace-team.functions.ts`):

- `setMemberManager({ slug, memberId, managerMemberId|null })` — `requireWorkspaceAdmin`. Prevents cycles (manager cannot be a descendant of the member).
- `getMyTeam({ slug })` — `requireWorkspaceManager`; returns direct reports with last-recognized date and recognition counts (this period).
- `getManagerDashboard({ slug })` — team recognition volume, who hasn't been recognized in N days ("recognition gaps"), team budget utilization.
- Reuse `createRecognition` (Feature A); manager views simply pre-filter the recipient picker to direct reports.

**UX flow.** Admin assigns managers in the directory (or via bulk import, Feature H). Managers get a "My team" tab: report list, "recognize" shortcuts, and a gentle "X hasn't been recognized in 30 days" nudge.

**Edge cases.** Manager removed from workspace → reports' `managerMemberId` set null (FK on delete) and surfaced to admin for reassignment. Org cycle attempt → rejected. Manager role downgraded to member → loses team views but keeps history.

**Acceptance criteria.** Admins can assign a manager to each member; managers see only their reports' team view; cycle creation is impossible; recognition gaps are visible to the manager.

---

## 4. Feature C — Values-based tagging (NEED · small)

**What this is.** Recognitions are tagged with one or more company values, making recognition "on-brand" and powering values analytics.

**Data model.** `workspaceValues` + `noteValueTags` (§1.3).

**Server functions** (new `workspace-values.functions.ts`):

- `listValues({ slug })` — active values, ordered. Public to all members (used in the compose modal).
- `createValue` / `updateValue` / `archiveValue` / `reorderValues` — `requireWorkspaceAdmin`. Archiving keeps historical tags intact (soft via `isActive`).
- Tagging happens inside `createRecognition` (Feature A) via `valueIds[]`.

**UX flow.** Admin defines 4–8 values in workspace settings (name, emoji, color). In compose, values render as selectable chips. On the wall and in analytics, recognitions show their value chips; clicking a chip filters the feed.

**Edge cases.** Value archived after use → still displays on old posts, hidden from compose. Duplicate value name in a workspace → blocked by `uq_workspace_value_name`. Zero values defined → compose hides the values section (graceful).

**Acceptance criteria.** Admin can CRUD/reorder values; members can tag 0..n values per recognition; archived values persist on historical posts but disappear from compose; feed filters by value.

---

## 5. Feature D — Company-funded gift budgets (HAVE IT · finish enforcement)

**What this is.** Each member (and/or each manager pool) has a recurring allowance to fund rewards. Enforced at send time, reset per period, all no-float.

**Current state.** `workspaces.giftBudget{Total,Remaining,PerEmployee,Period}`, `workspaceMembers.giftBudgetUsed` + `giftBudgetPeriodStart`, and `workspaceBudgetUsage` (per member, per month/year) all exist. **No enforcement logic or reset job exists yet.**

**Model & rules.**

- **Allowance, not a wallet.** `giftBudgetPerEmployee` × period defines each member's cap. `giftBudgetUsed` accrues within the current period; `workspaceBudgetUsage` is the immutable monthly ledger for reporting/reconciliation.
- **Period reset.** A scheduled job (daily) rolls members whose `giftBudgetPeriodStart` + period < now: reset `giftBudgetUsed=0`, set new `giftBudgetPeriodStart`. Unused allowance does **not** roll over by default (configurable later).
- **Two budget models** (pick per workspace via existing fields): per-employee giving allowance (default), or a manager-pooled budget (managers spend a shared pool on reports). MVP ships per-employee; pooled is a fast follow using `managerMemberId` to attribute against the manager's allowance.
- **No-float charge timing.** Reserving budget is a ledger entry; the actual Paystack charge to the company occurs when the reward is finalized (Features E/F). If payment fails, the budget reservation is released.

**Server functions** (new `workspace-budget.functions.ts`):

- `getMyBudget({ slug })` — current period cap, used, remaining, period end date.
- `checkBudget({ slug, amount })` — returns `{ ok, remaining }`; called by compose to gate the reward picker.
- `reserveAndRecordUsage({ slug, memberId, amount, refType, refId }, tx)` — internal, transactional: re-checks remaining inside the tx, increments `giftBudgetUsed`, upserts `workspaceBudgetUsage` for the month, decrements `workspaces.giftBudgetRemaining`. Throws on overspend (serializable or `SELECT ... FOR UPDATE` on the member row to prevent races).
- `releaseUsage(...)` — compensating entry on payment failure/refund.
- Admin: `setBudgetPolicy({ slug, perEmployee, period, total })`, `topUpBudget({ slug, amount })`, `setMemberBudgetOverride({ slug, memberId, amount })` — `requireWorkspaceAdmin`.

**UX flow.** Admin sets allowance + period in settings. Members see "₦X left this month" in compose; the reward picker disables options above remaining balance. Admin dashboard shows utilization by member/department.

**Edge cases.** Concurrent sends draining the last of a budget → row lock prevents negative balance. Mid-period policy change → applies to current period's cap immediately, used stays. Member added mid-period → prorate or full allowance (default: full; `giftBudgetPeriodStart=joinedAt`). Refund after period reset → ledger correction recorded in the original month.

**Acceptance criteria.** Reward sends are blocked when they would exceed remaining budget; concurrent sends never overspend; budgets reset on schedule; every spend and refund appears in `workspaceBudgetUsage`; admins can set policy, top up, and override per member.

---

## 6. Feature E — Gift-card redemption, company-funded (HAVE IT · adapt to workspace)

**What this is.** A reward attached to a recognition is a gift card the recipient redeems, paid by the company at face value, no float.

**Current state.** `giftCardProducts` (catalog, country/currency-filtered), `giftCardTransactions` (buyer, value, status, provider tx), and `orders`/`payments` with a `workspaceId` column already exist for the consumer flow. The buyer is currently the individual.

**Gap.** Attribute the purchase to the **workspace** (company-funded) rather than the sending individual, gate it on budget, and deliver via the recognition's channels.

**Data model.** Reuse `giftCardTransactions` (set `buyerId` = sender's user id, but add reconciliation via `orderId.workspaceId`); reuse `orders` (`workspaceId` set, a new lightweight order per company-funded reward) + `payments` (charged to the workspace payment method). No new tables; the `rewardTypeEnum` distinguishes reward kinds on the recognition payload.

**Flow (transactional, inside `createRecognition`).**

1. Validate budget via `checkBudget`.
2. Create `orders` row (`workspaceId`, `noteId`, `itemType='gift_card'`) + `orderItems`.
3. `reserveAndRecordUsage` for the face value.
4. Charge company payment method via Paystack (`payments`); **no funds held by Thirdnod** — provider settles to the gift-card provider/recipient.
5. On success: create `giftCardTransactions` (`status='completed'`), deliver redemption link to recipient (in-app + email/WhatsApp), notify (`reward_redeemed`).
6. On failure: `releaseUsage`, mark order failed, surface error to sender; recognition can still post without the reward (configurable) or roll back entirely (default: roll back the whole send so the message and reward stay consistent).

**UX flow.** In compose, "Add reward → Gift card" opens the country-filtered catalog (recipient's country from member profile), amounts capped by remaining budget. Recipient sees the gift on the recognition card and a "Redeem" CTA.

**Edge cases.** Provider out of stock / region unsupported → catalog hides it. Recipient never redeems → no float means nothing is stranded; track unredeemed for admin reporting (Guusto-style credit-back can be a later policy since funds aren't pre-held). Partial Paystack failure → idempotent retry keyed on `orderId`.

**Acceptance criteria.** A sender can attach an in-budget gift card; the company (not the sender) is charged at face value; the recipient receives a working redemption link; budget ledger and gift-card transaction are recorded; failures release budget and never leave Thirdnod holding funds.

---

## 7. Feature F — Charitable donation rewards (HAVE IT · lean in / extend)

**What this is.** Instead of (or alongside) a gift card, a recognition can trigger a donation to a charity — Thirdnod' ESG/compliance-aligned differentiator.

**Current state.** Not built. The no-float pivot already established donation/voucher mechanics conceptually; this formalizes it as a reward type.

**Data model.** `charities` + `donations` (§1.3); `rewardTypeEnum='donation'`; `workspaces.allowDonationRewards`.

**Server functions** (new `workspace-donations.functions.ts`):

- `listCharities({ slug })` — global + workspace-custom active charities.
- `createCharity` / `updateCharity` / `archiveCharity` — `requireWorkspaceAdmin` (custom charities); global charities seeded/admin-managed centrally.
- Donation execution runs inside `createRecognition` when `reward.type='donation'`: budget check → `orders` (+`workspaceId`) → `reserveAndRecordUsage` → Paystack charge to company → `donations` row (`status='completed'`) → notify recipient ("A donation was made in your honor to X") → optional public badge on the wall.

**UX flow.** Compose → "Add reward → Donate in their honor" → pick charity + amount (within budget) → recipient and wall show a donation badge; recipient is notified of the gift made in their name.

**Edge cases.** Charity payout details missing/invalid → block selection. Refund/clawback → `donationStatusEnum='refunded'` + budget correction. Workspace disables donations → option hidden.

**Acceptance criteria.** Admin can curate charities; a sender can donate in a teammate's honor within budget; company is charged at face value with no float; the recipient is notified and the wall shows a donation badge; donations appear in budget reporting.

---

## 8. Feature G — Internal wall + leaderboard (HAVE IT · extend)

**What this is.** The workspace's private recognition wall and a leaderboard of top givers/receivers.

**Current state.** `getWorkspaceWallNotes` and `getWorkspaceLeaderboard` exist; `workspaces.allowPublicWall` and `showLeaderboard` toggles exist.

**Gap.** Value/department filters on the wall, reward badges, leaderboard time windows + scope (whole workspace vs. department vs. my team), and an **opt-in public sharing** mode for employer branding.

**Server functions** (extend `workspace-notes.functions.ts`):

- `getRecognitionFeed` (see Feature A) — add `valueId`/`department` filters and reward badges.
- `getWorkspaceLeaderboard({ slug, window, scope })` — windows: this week/month/quarter/all-time; scopes: workspace/department/team. Returns top givers, top recognized, most-tagged values.
- `setWallVisibility({ slug, allowPublicWall })` — `requireWorkspaceAdmin`; when on, publishes an opt-in, anonymizable subset to a public `/w/<slug>/wall` route for recruiting/branding (respect per-note `hiddenFromWall`).

**Edge cases.** Public wall on but a member opts a note out → excluded. Leaderboard gaming (self-serve reactions) → rank by recognitions given/received, not reactions; consider weekly reset display. Empty states for new workspaces.

**Acceptance criteria.** Members filter the wall by value/department; leaderboard supports time windows and scopes; admins can turn on an opt-in public wall that excludes hidden notes.

---

## 9. Feature H — Member directory, departments, roles, invites, bulk import (HAVE IT · extend)

**What this is.** The admin surface for managing people: directory, roles, departments, invitations, and **CSV bulk import** (critical for B2B onboarding).

**Current state.** `workspace.functions.ts` covers members list, role changes, remove/leave, invite/cancel/resend, accept/decline, join links, and domain whitelist. Department is a free-text field on `workspaceMembers`.

**Gap.** (1) Bulk CSV import of members (name, email, role, department, job title, manager email, DOB, start date). (2) Directory enrichment (manager column, milestone dates). (3) Light department normalization (keep free-text but expose a distinct-departments query for filters). Org-wide a `departments` table is optional; defer unless filtering/perf needs it.

**Server functions** (extend `workspace.functions.ts`; new `workspace-import.functions.ts`):

- `bulkImportMembers({ slug, rows[] })` — `requireWorkspaceAdmin`. Validates each row, dedupes by email, creates invitations for non-members and updates profile fields (department, jobTitle, DOB, start date, manager) for existing members; resolves `managerMemberId` by email in a second pass; returns a per-row result report (created/updated/skipped/error). Respects `maxSeats`.
- `getDirectory({ slug, filter? })` — members with role, department, manager, job title, milestone dates; filters by department/role/manager.
- `listDepartments({ slug })` — distinct departments for filter UIs.
- `updateMemberAdminProfile({ slug, memberId, fields })` — `requireWorkspaceAdmin`; sets DOB, start date, department, job title, manager.

**UX flow.** Admin → People → "Import CSV": upload, column-map, preview validation report, confirm → invites sent, profiles populated. Directory shows enriched columns and filters.

**Edge cases.** CSV exceeds remaining seats → import up to limit, report the rest. Manager email not in file/workspace → leave manager null, flag in report. Re-import (idempotent) → updates, no duplicate invites. Malformed dates → row error, others proceed. **DOB is sensitive** — store only what's needed for birthday automation; gate visibility to admins/managers.

**Acceptance criteria.** Admin imports a CSV and gets a per-row report; existing members are updated, new ones invited, managers linked by email; seat limits respected; directory exposes role/department/manager filters.

---

## 10. Feature I — Automated work anniversaries & birthdays (NEED · high ROI)

**What this is.** The system detects upcoming birthdays and work anniversaries and either nudges the team/manager to recognize the person, or auto-posts a celebration — the single highest engagement-per-effort feature.

**Current state.** Not built. Requires the new member date fields and the milestone tracking table.

**Data model.** `workspaceMembers.dateOfBirth` + `employmentStartDate` (§1.2); `milestoneEvents` (§1.3); `workspaces.autoCelebrate*` + `celebrationMode` (notify | auto_post).

**Scheduled job.** A daily task (Vercel Cron / Nitro scheduled route at e.g. 07:00 in the workspace's locale; MVP: single daily UTC run). For each workspace with automation enabled:

1. Find members whose `dateOfBirth` month/day = today (birthday) or `employmentStartDate` month/day = today (anniversary, compute `yearsOfService`).
2. Upsert `milestoneEvents` (the `uq_milestone_event` constraint guarantees idempotency — re-runs don't duplicate).
3. If `celebrationMode='notify'`: notify the person's manager + teammates (in-app + chosen channel) with a one-tap "Celebrate" deep link into compose pre-filled with the recipient and a suggested message; set status `notified`.
4. If `celebrationMode='auto_post'`: create a recognition note from the workspace/owner, post to the wall, deliver to the recipient; set status `auto_posted`, store `noteId`.
5. When any member recognizes the person on their milestone day, flip the event to `completed`.

Implement as a new function `runMilestoneScan()` invoked by the cron route `src/routes/api/cron/milestones.ts` (protected by a cron secret). Reuse `createRecognition` for auto-posts.

**UX flow.** Admin toggles birthdays/anniversaries + mode in settings (and provides DOB/start dates via directory or CSV import). Members/managers get a "It's Ada's 3-year anniversary 🎉 — Celebrate" prompt. Optional "upcoming milestones this week" widget on the manager dashboard.

**Edge cases.** Missing DOB/start date → silently skipped (no celebration). Feb 29 → celebrate Feb 28 in non-leap years. Member joined today → don't fire a "0-year anniversary"; start anniversaries at year 1. Privacy: DOB shows month/day only to non-admins; allow a member to opt out of birthday celebration (later setting). Person leaves before the day → event not created/skipped. Timezone: MVP uses a single daily run; document the locale limitation.

**Acceptance criteria.** With automation on and dates present, the daily job creates exactly one milestone event per person per occasion; notify-mode nudges the team with a pre-filled compose link; auto-post-mode publishes a celebration; recognizing the person marks the event completed; missing dates are skipped without error.

---

## 11. Feature J — Recognition analytics dashboards (NEED · build)

**What this is.** Admin/manager reporting: participation, recognition volume over time, budget utilization, top values, top givers/receivers, department breakdowns, and "recognition gaps."

**Current state.** `getWorkspaceDashboardStats` (basic counts) and `getWorkspaceLeaderboard` exist; no analytics surface.

**Data model.** Compute on read from `notes`, `noteRecipients`, `noteValueTags`, `workspaceBudgetUsage`, `workspaceMembers`. Add denormalized counters (§1.3 optional) only if needed for scale.

**Server functions** (new `workspace-analytics.functions.ts`, all `requireWorkspaceManager`/`Admin` as appropriate):

- `getAnalyticsOverview({ slug, window })` — participation rate (% of members who gave AND % who received in window), total recognitions, recognitions-per-active-member, trend series (daily/weekly buckets), reward spend vs. budget.
- `getValueBreakdown({ slug, window })` — recognitions per value (the "are we living our values" chart).
- `getPeopleInsights({ slug, window })` — top givers, top recognized, and **recognition gaps** (members not recognized in N days), filterable by department.
- `getBudgetReport({ slug, period })` — per member/department: allocated, used, remaining; reward mix (gift card vs. donation); exportable CSV.

**UX flow.** Admin → Insights: KPI cards (participation, volume, spend), trend chart, values bar chart, leaderboards, gaps list, department filter, date-range picker, "Export CSV." Managers see the same scoped to their team.

**Edge cases.** Small teams → suppress percentages below a threshold to avoid noise/identifiability. Empty window → zero-states. Large workspaces → paginate/aggregate server-side; switch to counters if p95 latency degrades. Time zones → bucket by workspace locale where feasible, else UTC (documented).

**Acceptance criteria.** Admins/managers see participation, volume trend, values breakdown, budget utilization, and recognition gaps for a selectable window and department; CSV export works; manager view is scoped to direct reports.

---

## 12. Feature K — WhatsApp-native delivery (NEED · headline differentiator)

**What this is.** Recognitions and reward/redemption links delivered over WhatsApp — the channel where work actually happens in Thirdnod' market, and the answer to the incumbents' Slack-only reach.

**Current state.** `deliveryChannelEnum` includes `'whatsapp'` and `noteDeliveries` records channel/status, but there is no WhatsApp send implementation (email is the only wired channel via `sendEmail`).

**Data model.** Reuse `noteDeliveries` (channel `'whatsapp'`); `workspaceMembers.workPhone` + new `whatsappOptIn` (§1.2); `workspaceIntegrations` row (type `'whatsapp'`) holding provider credentials per workspace (or a single platform-level provider config in env for MVP).

**Provider.** Use WhatsApp Business Cloud API (Meta) or a regional aggregator (e.g. Termii / Africa's Talking) behind a provider-agnostic `src/lib/whatsapp.ts` mirroring `email.ts`: `sendWhatsApp({ to, templateName, variables }) → { ok, error }`. WhatsApp requires **pre-approved message templates** for business-initiated messages — define templates for: recognition received, reward redemption link, milestone celebration.

**Server functions / integration points.**

- Extend the delivery fan-out in `createRecognition` and `runMilestoneScan`: if recipient has `whatsappOptIn` + `workPhone`, call `sendWhatsApp` and insert a `noteDeliveries` row (status from result).
- `setWhatsAppOptIn({ slug, optIn })` — member self-service consent (required for compliance).
- Phase 2 (inbound): a webhook route `src/routes/api/whatsapp/webhook.ts` to receive replies and, later, allow "recognize @name for …" via WhatsApp. Out of MVP scope; note the seam.

**UX flow.** Member enables WhatsApp recognitions in their profile (consent + verify number). Thereafter recognitions/redemptions arrive as WhatsApp messages with a deep link back into Thirdnod. Admin connects/sees the WhatsApp integration in settings.

**Edge cases.** No opt-in or no number → silently fall back to email/in-app. Template not approved / send fails → record `failed` in `noteDeliveries`, fall back to email. Phone format/country invalid → validation error on opt-in. Consent/withdrawal must be honored immediately (set `whatsappOptIn=false`). Rate limits / 24-hour session window → use templates for business-initiated sends.

**Acceptance criteria.** A consented member with a valid number receives recognitions and redemption links via WhatsApp; non-consented members fall back gracefully; every attempt is logged in `noteDeliveries`; opt-out takes effect immediately.

---

## 13. Feature L — Slack / Microsoft Teams integration (NEED · later, phased)

**What this is.** Recognize from Slack/Teams and broadcast recognitions to a channel — table stakes for mid-market credibility, but **after** WhatsApp and core loop.

**Current state.** Not built.

**Data model.** `workspaceIntegrations` (type `'slack'`/`'microsoft_teams'`, `externalTeamId`, `defaultChannelId`, encrypted token, `config`) (§1.3).

**Scope (phased).**

- **Phase 1 — outbound:** On recognition publish, post a formatted message to the workspace's connected channel. OAuth connect flow in settings; store token encrypted; `requireWorkspaceAdmin` to connect/disconnect.
- **Phase 2 — inbound:** Slash command `/recognize @user for #value: message` and Teams equivalent; maps Slack/Teams user → `workspaceMembers` (by email), runs `createRecognition`, supports reward selection via interactive components.
- **Phase 3 — identity:** optional SSO via the same provider (defer; see open decisions).

**Server functions / routes.** OAuth callback routes under `src/routes/api/integrations/{slack,teams}/`; `connectIntegration` / `disconnectIntegration` / `setDefaultChannel`; outbound posting hooked into the `createRecognition` delivery fan-out (same place as email/WhatsApp).

**Edge cases.** Token revoked externally → mark integration inactive, surface a reconnect prompt. User not matched by email → prompt to link. Channel deleted → fall back to no-op + admin notice.

**Acceptance criteria (Phase 1).** Admin connects Slack/Teams via OAuth; new recognitions post to the chosen channel; disconnect stops posting; token stored encrypted.

---

## 14. Points-based recognition & redemption (Features M–P)

A configurable points economy that runs **alongside** (or instead of) the cash gift budget. Points are an internal currency, not held funds — real money only moves when a point is redeemed for a gift card (company charged at that moment, no float). Store-item redemptions are fulfilled by the company itself. This makes points the most AML-clean reward path Thirdnod can offer.

**Configurable per workspace** (`workspaces.recognitionMode`): `cash` (today's gift budget only), `points` (points only), or `hybrid` (both). The recognition compose UI adapts to the mode.

### 14.1 Feature M — Points economy & allowances

**What this is.** Each member gets a recurring **giving allowance** (points to give) and accrues a **redeemable balance** (points earned). Giving recognition moves points from the giver's allowance to the recipient's redeemable balance.

**Two balances, one ledger.** `pointsTransactions` is the immutable source of truth; `workspaceMembers.pointsAllowanceRemaining` and `pointsRedeemableBalance` are denormalized caches that must always reconcile to the ledger. All mutations are transactional with a row lock on the member (mirroring the cash-budget pattern in Feature D).

- **Allowance** resets each `giftBudgetPeriod`; unused giving allowance **expires** (does not roll over).
- **Redeemable balance** persists until redeemed, or expires after `pointsExpireMonths` if set (null = never).
- **Monetary backing.** `workspaces.pointValue` sets the cash value of 1 point in the workspace currency (e.g. 1 pt = ₦100). It prices gift-card redemptions and sizes the company's outstanding-points liability. Store items are priced directly in points by the company, independent of `pointValue`.

**Server functions** (new `workspace-points.functions.ts`):

- `getMyPoints({ slug })` — allowance remaining, redeemable balance, lifetime earned, period end.
- `getPointsLedger({ slug, memberId?, cursor? })` — paginated history (self; admins any member).
- `awardPoints(...)` — **internal**, called inside `createRecognition` when mode is points/hybrid: re-checks allowance under a row lock, decrements giver allowance, increments recipient redeemable + lifetime, writes paired `given`/`received` ledger rows, fires `points_received` notification.
- `grantAllowances()` — internal, run by the period-reset job (shared with Feature D): writes `allowance_grant` rows, sets `pointsAllowanceRemaining = monthlyPointsAllowance`, stamps `pointsAllowancePeriodStart`.
- `expireRedeemablePoints()` — internal, run by the same daily job when `pointsExpireMonths` is set.
- Admin: `setPointsPolicy({ slug, recognitionMode, pointValue, monthlyPointsAllowance, period, voteCostMode, maxVotesPerRecognition, pointsExpireMonths })`, `adjustPoints({ slug, memberId, balanceType, points, reason })` (manual grant/clawback, writes an `adjustment` row — `requireWorkspaceAdmin`).

**Extend `createRecognition` (Feature A).** Add `pointsAwarded?` (required when mode = points, optional/ignored when mode = cash). Validate against the giver's allowance; the points move and the optional cash reward (hybrid) are independent. A recognition can therefore carry points, a value tag, and (in hybrid) a cash gift simultaneously.

**UX flow.** Compose shows "You have N points to give this month." Giver enters a point amount (or picks from quick chips). Recipient is notified they earned points; their balance updates live. A wallet view shows allowance vs. redeemable balance and history.

**Edge cases.** Insufficient allowance → Send disabled with reason. Mode = cash → points UI hidden entirely. Concurrency → member row lock prevents over-giving. Manual adjustment → always via ledger, never a bare balance write. Member leaves with a redeemable balance → admin is prompted to settle/zero it (policy decision, §16).

**Acceptance criteria.** Members give points within their allowance; recipients' redeemable balances rise; the ledger reconciles to cached balances at all times; allowances reset and (optionally) redeemable points expire on schedule; admins can set policy and make audited adjustments; cash-mode workspaces never see points.

### 14.2 Feature N — Voting / add-on points

**What this is.** Other teammates can vote on a recognition; each vote moves a point to the recipient. Voting is the lightweight "I agree, this deserves more" mechanic that amplifies good recognitions.

**Cost model** (`workspaces.voteCostMode`, default `allowance`):

- **`allowance`** (default, recommended) — each vote deducts 1 pt from the **voter's** allowance and credits 1 pt to the recipient's redeemable balance. Total company liability stays capped at the sum of allowances.
- **`free_capped`** — votes are free; recipient gains 1 pt per unique voter, capped at `maxVotesPerRecognition`.
- **`free`** — free and unlimited (flagged as financially uncapped; only sensible if `pointValue` is symbolic).

**Data model.** `recognitionVotes` (one row per voter per recognition, `uq_recognition_vote` enforces single vote); each vote writes paired `vote_given`/`vote_received` ledger rows (in `allowance` mode) or just `vote_received` (free modes).

**Server functions** (`workspace-points.functions.ts`):

- `voteOnRecognition({ slug, noteId })` — `requireWorkspaceMember`. Blocks voting on your own received recognition and (configurable) on your own given one; enforces the cost model under a row lock; idempotent via the unique constraint.
- `unvoteRecognition({ slug, noteId })` — optional, within a short window; reverses the ledger entries and the recipient's balance.
- `getRecognitionVoters({ slug, noteId })` — voter list + total vote points for the feed card.

**UX flow.** Each recognition card shows a vote button with a running point tally and voter avatars. In `allowance` mode the button shows the cost ("Vote · 1 pt"); when the voter's allowance is empty it disables with a tooltip.

**Edge cases.** Double vote → blocked by unique constraint. Voting after recipient left → blocked. `free_capped` cap reached → button disabled. Vote in `allowance` mode with empty allowance → blocked. Unvote after recipient already redeemed the points → disallow (balance already spent).

**Acceptance criteria.** A member votes at most once per recognition; the configured cost model is enforced exactly; recipient balances and the ledger update atomically; caps and self-vote rules hold; the feed shows accurate tallies.

### 14.3 Feature O — Points redemption (gift cards + store)

**What this is.** Members spend their redeemable balance on gift cards or company store items.

**Redeem → gift card.** Catalog denominations are priced in points as `ceil(faceValue / pointValue)`. On redeem (transactional, member row lock): verify balance → create `orders` (`workspaceId`, `itemType='gift_card'`) + `payments` (company charged face value via Paystack, **no float**) + `giftCardTransactions` → decrement redeemable balance → ledger `redeemed` row → deliver redemption link (in-app + email/WhatsApp). Payment failure → release points (ledger `refund`), mark order failed.

**Redeem → store item.** See Feature P (no external payment; fulfilled by the company).

**Server functions** (new `workspace-redemption.functions.ts`):

- `getRedemptionCatalog({ slug })` — gift-card options priced in points (filtered by recipient country/currency) + active store items.
- `redeemForGiftCard({ slug, giftCardProductId, faceValue })` — the flow above; prices points at confirmation time so a `pointValue` change mid-session can't be exploited.
- `redeemForStoreItem({ slug, storeProductId })` — delegates to Feature P.
- `getMyRedemptions({ slug })` — history across both reward types.

**UX flow.** "Redeem points" → tabbed catalog (Gift cards / Company store) with everything priced in points and affordability shown against the member's balance → confirm → status tracking.

**Edge cases.** Balance race → row lock. `pointValue` changed between browse and confirm → re-price and re-confirm. Gift denomination unavailable in region → hidden. Partial Paystack failure → idempotent retry on `orderId`, else refund points. Redeeming exactly to zero → allowed; never negative.

**Acceptance criteria.** Members redeem only up to their balance; gift-card redemptions charge the company at face value with no float and deliver a working link; failures refund points; store redemptions route to Feature P; history is accurate.

### 14.4 Feature P — Company-managed store

**What this is.** Each company curates its own catalog of point-priced rewards (swag, an extra PTO day, lunch with the CEO, branded merch, etc.), with per-item fulfillment rules.

**Data model.** `workspaceStoreProducts` (point price, optional stock, per-item `fulfillmentMode`) + `workspaceStoreRedemptions` (status lifecycle).

**Server functions** (new `workspace-store.functions.ts`):

- Admin catalog: `createStoreProduct` / `updateStoreProduct` / `archiveStoreProduct` / `reorderStoreProducts` / `uploadStoreProductImage` (R2, reuse the logo-upload pattern) — `requireWorkspaceAdmin`.
- `listStoreProducts({ slug })` — active items for members (affordability vs. balance).
- `redeemStoreItem({ slug, storeProductId })` — transactional: verify balance + stock under lock → decrement points (ledger `redeemed`) → decrement stock → create `workspaceStoreRedemptions`. If item `fulfillmentMode='auto'` → status `fulfilled` immediately; if `'approval'` → status `pending_approval`. Notify member (`redemption_status`).
- Fulfillment queue (admin/manager): `getFulfillmentQueue({ slug, status? })`, `approveRedemption` (→ `approved`), `markFulfilled` (→ `fulfilled`, stamp `fulfilledAt`/`handledByUserId`), `rejectRedemption({ reason })` (→ `rejected`, **refund points** via ledger + restore stock).

**UX flow.** Admin builds the store under workspace settings (name, image, points price, stock, auto vs. approval). Members browse the "Company store" tab, redeem, and track status. Admins work a fulfillment queue, marking items done or rejecting (auto-refund).

**Edge cases.** Out of stock at redemption → blocked. Reject after points spent → points + stock restored via ledger/compensating update. Item archived with redemptions pending → existing redemptions still fulfillable; item hidden from catalog. Stock race → row lock on the product. Unlimited stock (`null`) → skip the stock check.

**Acceptance criteria.** Admins CRUD point-priced items with optional stock and per-item fulfillment mode; members redeem within balance and stock; auto items fulfill instantly while approval items queue; rejection refunds points and restores stock; the fulfillment queue reflects accurate state.

### 14.5 Cross-feature updates

- **Wall & leaderboard (Feature G):** recognition cards show points awarded + vote tally; leaderboard adds "most points given/received" and "most-voted recognitions" for the selected window.
- **Analytics (Feature J):** add points distributed, points redeemed, **outstanding redeemable liability** (Σ redeemable balances × `pointValue`), redemption mix (gift card vs. store), and store-item performance. Outstanding liability is the key finance number for a points economy.
- **WhatsApp/Slack (Features K/L):** "you earned N points / a vote" and redemption-status messages reuse the same delivery fan-out.

---

## 15. Consolidated migration & build order

**Single migration (§1)** introduces:

- **§1.1–1.3 (Features A–L):** 5 enums + `notificationTypeEnum` extension; columns on `workspaceMembers` (managerMemberId, dateOfBirth, employmentStartDate, whatsappOptIn, status) and `workspaces` (autoCelebrate*, celebrationMode, allowDonationRewards); tables `workspaceValues`, `noteValueTags`, `milestoneEvents`, `charities`, `donations`, `workspaceIntegrations`.
- **§1.4 (Features M–P, points):** 6 enums (recognitionMode, voteCostMode, pointsTxType, pointsBalanceType, storeFulfillmentMode, storeRedemptionStatus) + `rewardTypeEnum`/`notificationTypeEnum` extensions; columns on `workspaces` (recognitionMode, pointValue, monthlyPointsAllowance, voteCostMode, maxVotesPerRecognition, pointsExpireMonths) and `workspaceMembers` (pointsAllowanceRemaining, pointsRedeemableBalance, pointsAllowancePeriodStart, pointsEarnedLifetime); tables `pointsTransactions`, `recognitionVotes`, `workspaceStoreProducts`, `workspaceStoreRedemptions`.

Generate with `pnpm db:generate`, apply with `pnpm db:migrate`. Export all new tables from `schema/index.ts`. (Ship as one migration, or split A–L and M–P into two if points lands in a later cycle.)

**Recommended build order** (each ships independently and adds value):

1. **Foundation:** migration + extract/share `requireWorkspaceAdmin/Manager` helpers + directory enrichment (Feature H, minus bulk import).
2. **Core loop:** Feature A (recognition) + Feature C (values) — the product becomes usable.
3. **Points economy:** Feature M (points + allowances) + Feature N (voting) — choose `recognitionMode` per workspace; this is the mechanic this product is built around, so it lands early.
4. **Wall & leaderboard polish:** Feature G (with points + vote tallies).
5. **Redemption:** Feature P (company store) → Feature O (points → gift cards) → cash rewards Feature D (budgets) → E (gift cards) → F (donations). Store-only redemption is the simplest no-float path and can ship before any Paystack reward flow.
6. **Manager layer:** Feature B + bulk import (Feature H remainder) — unlocks real org onboarding.
7. **Automation:** Feature I (milestones) — recurring engagement.
8. **Analytics:** Feature J (incl. outstanding-points liability) — the buyer-facing proof.
9. **WhatsApp:** Feature K — the differentiator.
10. **Slack/Teams:** Feature L, phased — mid-market credibility.

Items 1–4 are a credible internal MVP (points + store, fully no-float, no payment integration needed); 1–8 is a sellable product; 9 is the wedge; 10 is the upmarket unlock.

## 16. Open decisions & compliance flags

- **No-float charge timing (must confirm).** This spec charges the company per reward at send time via Paystack with no held balance. Confirm whether the commercial model is pay-per-reward (cleanest for AML) or pre-paid credit terms/invoicing (introduces a receivable, still no float). This affects Features D–F and points→gift-card redemption (Feature O).
- **Points monetary value & liability.** `pointValue` makes outstanding redeemable points a real liability (Σ balances × pointValue). Decide: is `pointValue` a firm cash commitment (company must honour every point as a gift card) or symbolic (points only ever buy store items the company fulfils)? The safest no-float launch is **store-only redemption** until the gift-card-at-redemption flow is confirmed.
- **Points expiry.** Decide `pointsExpireMonths` default (e.g. expire redeemable points 12 months after earning) to cap accumulating liability, or never-expire for goodwill. Affects Feature M.
- **Departing members' balances.** Policy for a member who leaves holding redeemable points: forfeit, force-redeem before offboarding, or pay out. Affects Features M, H.
- **Vote cost default.** Shipping `voteCostMode='allowance'` (votes spend the voter's allowance) per your choice; `free`/`free_capped` remain configurable but flag that free modes uncap liability when `pointValue` is real. Affects Feature N.
- **Unredeemed rewards.** Because nothing is pre-held, unredeemed gift cards don't strand Thirdnod funds. Decide the policy: expire-and-credit-back-to-budget (Guusto-style, requires the provider to support voiding) vs. leave issued. Affects Feature E reporting.
- **DOB sensitivity.** `dateOfBirth` is sensitive personal data. Store month/day usage only where possible, restrict visibility to admins/managers, and allow member opt-out of birthday celebrations. Affects Features H, I.
- **Pooled vs. per-employee budgets.** MVP ships per-employee. Confirm whether manager-pooled budgets are needed for the first customers (fast follow via `managerMemberId`).
- **Self-recognition.** Blocked by default; expose as a workspace setting if a customer asks.
- **Timezone for automation.** MVP runs one daily milestone scan (UTC). Per-workspace locale scheduling is a later refinement.
- **SSO/SCIM.** Deferred (per analysis). Revisit when the first mid-market deal requires it; `workspaceIntegrations` and email-based identity leave room for it.

---

*Grounded in the live schema (`src/lib/db/schema/{workspaces,notes,group-notes,gift-cards,orders,enums,notifications}.ts`) and server functions (`workspace.functions.ts`, `workspace-notes.functions.ts`, `group-notes.functions.ts`, `auth.functions.ts`) as of June 2026. All new schema follows the existing Drizzle/pgTable conventions; all server functions follow the `createServerFn` + zod `inputValidator` + `ensureSession` pattern.*

