# Teams — Database Schema

Parent: Thirdnod for Teams · Human-readable data model for the Teams additions. The actual Drizzle/TypeScript lives on the **Drizzle Schema** page. All of this ships as **one migration** (`pnpm db:generate` → `pnpm db:migrate`).

The model **extends** the existing schema — it reuses `notes` (with `workspaceId` set) as recognitions, and reuses `giftCardTransactions` / `orders` / `payments` / `noteDeliveries` / `notifications`. New objects below.

## New enums

| Enum | Values | Used by |
| --- | --- | --- |
| `milestone_type` | birthday, work_anniversary | Milestone automation |
| `milestone_event_status` | pending, auto_posted, notified, completed, skipped | Milestone automation |
| `reward_type` | gift_card, donation, shop_product, store_item | Recognition reward attach |
| `donation_status` | pending, completed, failed, refunded | Donations |
| `integration_type` | slack, microsoft_teams, whatsapp | Channel integrations |
| `recognition_mode` | cash, points, hybrid | Per-workspace economy mode |
| `vote_cost_mode` | allowance, free_capped, free | Voting cost |
| `points_tx_type` | allowance_grant, given, received, vote_given, vote_received, redeemed, refund, adjustment, expired | Points ledger |
| `points_balance_type` | allowance, redeemable | Points ledger |
| `store_fulfillment_mode` | auto, approval | Company store items |
| `store_redemption_status` | pending_approval, approved, fulfilled, rejected, cancelled | Store redemptions |

Also **extend** existing `notification_type` with `recognition_received`, `recognition_value_tagged`, `budget_low`, `milestone_upcoming`, `reward_redeemed`, `points_received`, `points_voted`, `allowance_granted`, `redemption_status`.

## New columns on existing tables

**`workspaceMembers`** — `managerMemberId` (self-FK, nullable; one-level org tree), `dateOfBirth` (date), `employmentStartDate` (date), `whatsappOptIn` (bool), `status` (active/suspended/deactivated), plus points: `pointsAllowanceRemaining` (int), `pointsRedeemableBalance` (int), `pointsAllowancePeriodStart` (timestamp), `pointsEarnedLifetime` (int).

**`workspaces`** — `autoCelebrateBirthdays` (bool), `autoCelebrateAnniversaries` (bool), `celebrationMode` (notify/auto_post), `allowDonationRewards` (bool), plus points: `recognitionMode` (cash/points/hybrid, default points), `pointValue` (decimal — cash value of 1 point), `monthlyPointsAllowance` (int), `voteCostMode` (default allowance), `maxVotesPerRecognition` (int), `pointsExpireMonths` (int, null = never). The points allowance period reuses the existing `giftBudgetPeriod`.

## New tables

**`workspace_values`** — a company value. Columns: workspaceId (FK cascade), name, description, emoji, color (hex), displayOrder, isActive, timestamps. Unique (workspaceId, name).

**`note_value_tags`** — links a recognition to a value (0..n per recognition). Columns: noteId (FK cascade), workspaceValueId (FK cascade), createdAt. Unique (noteId, workspaceValueId).

**`milestone_events`** — a generated celebration (idempotency + audit). Columns: workspaceId (FK), memberId (FK), type (milestone_type), eventDate (date), yearsOfService (int, null for birthdays), status (milestone_event_status), noteId (auto-posted recognition, nullable), timestamps. Unique (workspaceId, memberId, type, eventDate).

**`charities`** — donation targets. Columns: workspaceId (FK, null = global), name, description, logoUrl, countryCode, payoutRef (jsonb), isActive, timestamps.

**`donations`** — a donation made as a reward. Columns: workspaceId (FK), charityId (FK), donorMemberId (FK), noteId (nullable), orderId (links to orders for payment), amount (decimal), currencyCode, status (donation_status), externalTxId, timestamps.

**`workspace_integrations`** — Slack/Teams/WhatsApp connections. Columns: workspaceId (FK), type (integration_type), externalTeamId, defaultChannelId, accessTokenEnc (encrypted), config (jsonb), isActive, connectedByUserId (FK), timestamps. Unique (workspaceId, type).

**`points_transactions`** — immutable points ledger; the single source of truth that member balances must reconcile to. Columns: workspaceId (FK), memberId (FK), balanceType (allowance/redeemable), type (points_tx_type), points (signed int), noteId (nullable), refType, refId, createdAt.

**`recognition_votes`** — point-bearing votes (distinct from emoji `noteReactions`). Columns: workspaceId (FK), noteId (FK cascade), voterMemberId (FK), pointsAwarded (int, default 1), createdAt. Unique (noteId, voterMemberId) → one vote per person per recognition.

**`workspace_store_products`** — company-managed catalog priced in points. Columns: workspaceId (FK), name, description, imageUrl, category, pointsPrice (int), stockQuantity (int, null = unlimited), fulfillmentMode (auto/approval), isActive, displayOrder, deletedAt, timestamps.

**`workspace_store_redemptions`** — a store redemption’s lifecycle. Columns: workspaceId (FK), memberId (FK), storeProductId (FK), pointsSpent (int), status (store_redemption_status), fulfillmentNote, handledByUserId (FK), createdAt, fulfilledAt.

## Reuse (no new tables)

- **Recognitions** = `notes` rows with `workspaceId` set; recipients via `noteRecipients`; engagement via `noteReactions` / `noteResponses`; delivery via `noteDeliveries` (email/whatsapp/sms/social).
- **Gift-card redemptions** (cash- or points-funded) reuse `giftCardProducts` / `giftCardTransactions` / `orders` (with `workspaceId`) / `payments` (company charged at redemption — no float).
- **Cash budgets** reuse `workspaces.giftBudget*`, `workspaceMembers.giftBudgetUsed`, `workspaceBudgetUsage`.