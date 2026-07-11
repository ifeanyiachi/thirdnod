# Teams — Feature Specifications

Parent: Thirdnod for Teams · Schema details live on the **Database Schema** and **Drizzle Schema** pages; this page is behavior, server functions, UX, edge cases, and acceptance criteria.

## Conventions

- Server functions: `createServerFn({ method })` + `.inputValidator((d) => zod.parse(d))` + `.handler`. Auth via `ensureSession()` / `getSession()`. Workspace guards `requireWorkspaceMember/Admin(slug)` **already exist** (but `requireWorkspaceMember` is duplicated across two files — extract to a shared `workspace-auth.ts` and add `requireWorkspaceManager`).
- Money: `decimal(10,2)`; points: `integer`. Currency from `workspaces.currencyCode` (default NGN).
- **No-float principle:** budgets/points are an allowance ledger, never held cash. Money moves at the moment a reward is sent/redeemed, via Paystack, charged to the company at face value. Points are internal currency — the most AML-clean path.

## Feature A — Peer-to-peer recognition feed (NEED · partly built)

The core loop: any member recognizes a teammate with a short note, optional value tags, and an optional reward (points / gift card / donation). Posts land on the internal wall. **Built:** `saveWorkspaceNote`, `getWorkspaceWallNotes`, reactions/responses. **Gap:** member-typed recipient (not free email) so analytics/budgets work; value tagging; reward attach; manager visibility; receipt notifications.

- **Functions:** `createRecognition({ slug, recipientMemberId, messageBody, summary?, valueIds?, pointsAwarded?, reward?, customization? })` (transactional: note + recipient + value tags + optional points/reward + notification + delivery fan-out); `getRecognitionFeed` (adds value/department/from/to filters + reward badges); `reactToRecognition` / `respondToRecognition`.
- **UX:** “Recognize” → pick teammate (directory typeahead), write message, tap value chips, optional points + reward (gated by balance/budget), preview, send.
- **Edge cases:** recipient left mid-compose → block; insufficient budget/allowance → disable send; duplicate submits → idempotency key; self-recognition blocked by default.
- **Acceptance:** recognize a teammate with values + optional in-budget reward in one action; recipient notified in-app + enabled channels; post renders with values + reward badge; analytics update.

## Feature B — Manager → report recognition & org structure (NEED · light)

Managers see and recognize direct reports, get team views, optionally a manager budget. Adds `workspaceMembers.managerMemberId` (self-FK → one-level org tree).

- **Functions:** `setMemberManager` (admin; prevents cycles); `getMyTeam` (manager; reports + last-recognized + counts); `getManagerDashboard` (volume, recognition gaps, team budget). Reuse `createRecognition`.
- **Edge cases:** manager removed → reports’ manager set null, surfaced to admin; cycle attempt rejected; role downgrade keeps history.
- **Acceptance:** assign a manager per member; managers see only their reports; cycles impossible; gaps visible.

## Feature C — Values-based tagging (NEED · small)

Recognitions tagged with company values; powers values analytics. New `workspaceValues` + `noteValueTags`.

- **Functions:** `listValues`; `createValue` / `updateValue` / `archiveValue` / `reorderValues` (admin). Tagging happens in `createRecognition`.
- **Edge cases:** archived value persists on old posts, hidden from compose; duplicate name blocked; zero values → compose hides the section.
- **Acceptance:** admin CRUD/reorder values; 0..n per recognition; archived persist; feed filters by value.

## Feature D — Company-funded gift budgets (HAVE IT · finish enforcement)

Cash allowance per member/period, enforced at send time, reset per period, no-float. **Built:** budget fields + `workspaceBudgetUsage`. **Gap:** enforcement + reset job.

- **Rules:** allowance not wallet; period reset (no rollover by default); per-employee (MVP) or manager-pooled (fast follow); charge at reward finalization, release on failure.
- **Functions:** `getMyBudget`; `checkBudget`; `reserveAndRecordUsage` (transactional, row lock, throws on overspend); `releaseUsage`; admin `setBudgetPolicy` / `topUpBudget` / `setMemberBudgetOverride`.
- **Acceptance:** sends blocked over remaining; concurrent sends never overspend; budgets reset on schedule; every spend/refund in the ledger.

## Feature E — Gift-card redemption, company-funded (HAVE IT · adapt)

A gift attached to a recognition, paid by the **company** at face value, no float. Reuse `giftCardProducts` / `giftCardTransactions` / `orders` (`workspaceId`) / `payments`. Flow (transactional): budget check → order + item → reserve usage → Paystack charge to company → gift-card tx → deliver redemption link → notify. Failure → release budget, roll back.

- **Acceptance:** attach in-budget gift card; company (not sender) charged at face value; recipient gets a working link; failures release budget; Thirdnod never holds funds.

## Feature F — Charitable donation rewards (HAVE IT · lean in)

Donate in a teammate’s honor instead of/with a gift card — the ESG/compliance-aligned differentiator. New `charities` + `donations`; `workspaces.allowDonationRewards`.

- **Functions:** `listCharities`; `createCharity` / `updateCharity` / `archiveCharity` (admin). Execution inside `createRecognition` when `reward.type='donation'`: budget check → order → reserve → Paystack to company → donation row → notify recipient → optional wall badge.
- **Acceptance:** curate charities; donate within budget; company charged at face value no float; recipient notified; wall shows badge; donations in reporting.

## Feature G — Internal wall + leaderboard (HAVE IT · extend)

**Built:** `getWorkspaceWallNotes`, `getWorkspaceLeaderboard`, `allowPublicWall` / `showLeaderboard`. **Add:** value/department filters, reward + points + vote badges, leaderboard windows (week/month/quarter/all) and scopes (workspace/department/team), and opt-in **public** wall for employer branding (respects per-note `hiddenFromWall`).

- **Acceptance:** filter by value/department; leaderboard windows + scopes; opt-in public wall excludes hidden notes.

## Feature H — Directory, departments, roles, invites, bulk import (HAVE IT · extend)

**Built:** members, roles, invites, join links, domain whitelist. **Add:** CSV **bulk import** (critical for B2B onboarding), directory enrichment (manager, milestone dates), distinct-departments query.

- **Functions:** `bulkImportMembers` (validate, dedupe by email, invite new + update existing, resolve managers by email, per-row report, respect `maxSeats`); `getDirectory`; `listDepartments`; `updateMemberAdminProfile` (DOB, start date, dept, title, manager).
- **Edge cases:** CSV over seats → import to limit + report rest; unknown manager email → null + flagged; re-import idempotent; DOB is sensitive → admin/manager visibility only.
- **Acceptance:** import a CSV → per-row report; existing updated, new invited, managers linked; seat limits respected; directory filters by role/department/manager.

## Feature I — Automated anniversaries & birthdays (NEED · high ROI)

Daily job detects birthdays / work anniversaries and either nudges the team to recognize or auto-posts a celebration. New member date fields + `milestoneEvents` + `workspaces.autoCelebrate*` / `celebrationMode`. **Scheduled job is net-new infra** (Vercel Cron → protected route `api/cron/milestones`).

- **Logic:** match month/day → upsert `milestoneEvents` (unique constraint = idempotent) → notify (one-tap pre-filled compose) or auto-post → mark completed when recognized.
- **Edge cases:** missing dates skipped; Feb 29 → Feb 28; no “0-year” anniversary; DOB month/day only to non-admins; opt-out; single daily UTC run (locale later).
- **Acceptance:** one event per person per occasion; notify-mode nudges with pre-filled link; auto-post publishes; recognition marks completed; missing dates skip cleanly.

## Feature J — Recognition analytics dashboards (NEED · build)

Admin/manager reporting computed on read from existing tables. **Functions:** `getAnalyticsOverview` (participation %, volume, trend, spend vs budget); `getValueBreakdown`; `getPeopleInsights` (top givers/recognized, **recognition gaps**); `getBudgetReport` (CSV). With points (Features M–P): points distributed/redeemed, **outstanding redeemable liability** (Σ balances × pointValue), redemption mix, store performance.

- **Edge cases:** small teams → suppress identifiable %; large → server-side aggregate / add counters; UTC bucketing documented.
- **Acceptance:** participation, trend, values, budget, gaps for a window + department; CSV export; manager view scoped to reports.

## Feature K — WhatsApp-native delivery (NEED · headline)

Recognitions + redemption links over WhatsApp — the channel where work happens locally. `deliveryChannelEnum` already has `whatsapp`; **no send impl yet**. Reuse `noteDeliveries`; `workspaceMembers.workPhone` + `whatsappOptIn`; provider-agnostic `src/lib/whatsapp.ts` (Meta Cloud API or Termii / Africa’s Talking) with pre-approved templates.

- **Integration:** extend delivery fan-out in `createRecognition` + milestone job; `setWhatsAppOptIn` (consent); Phase 2 inbound webhook (out of MVP).
- **Edge cases:** no opt-in/number → fall back to email/in-app; send fail → log `failed` + fall back; opt-out immediate; 24-hour window → templates.
- **Acceptance:** consented members receive via WhatsApp; non-consented fall back; every attempt logged; opt-out instant.

## Feature L — Slack / Microsoft Teams (NEED · later, phased)

`workspaceIntegrations` (type, external team/channel, encrypted token, config). **Phase 1 outbound:** post recognitions to a channel (OAuth connect, admin-gated). **Phase 2 inbound:** `/recognize @user for #value: message` → `createRecognition`. **Phase 3:** optional SSO (deferred).

- **Acceptance (P1):** admin connects via OAuth; new recognitions post to channel; disconnect stops; token encrypted.

---

# Points economy (Features M–P)

A configurable points system that runs **alongside** or instead of the cash budget (`workspaces.recognitionMode` = cash / points / hybrid). Points are internal currency — money only moves when a point is redeemed for a gift card (company charged then) or never (store items the company fulfils). Most AML-clean reward path available.

## Feature M — Points economy & allowances

Each member has a **giving allowance** (resets per period, no rollover) and a **redeemable balance** (persists, optional expiry via `pointsExpireMonths`). `pointsTransactions` is the immutable ledger; member balances are denormalized caches that must reconcile to it. `workspaces.pointValue` sets the cash value of a point (prices gift-card redemptions + sizes liability).

- **Functions:** `getMyPoints`; `getPointsLedger`; `awardPoints` (internal, in `createRecognition`, row-locked); `grantAllowances` (period-reset job, shared with Feature D); `expireRedeemablePoints`; admin `setPointsPolicy` / `adjustPoints` (audited).
- **Edge cases:** insufficient allowance → disabled; cash-mode hides points; concurrency → row lock; adjustments only via ledger; departing member balance → settle policy.
- **Acceptance:** give within allowance; recipient balance rises; ledger reconciles always; allowances reset + points expire on schedule; admins set policy + audited adjustments.

## Feature N — Voting / add-on points

Teammates vote on a recognition; each vote moves a point to the recipient. `workspaces.voteCostMode` (default **allowance** — vote spends 1 pt from the voter, capping liability to total allowances; alternatives `free_capped`, `free`). `recognitionVotes` enforces one vote per voter per recognition; paired ledger rows.

- **Functions:** `voteOnRecognition` (blocks self-vote, enforces cost model under lock, idempotent); `unvoteRecognition` (windowed reversal); `getRecognitionVoters`.
- **Edge cases:** double vote blocked; vote after recipient left blocked; cap reached → disabled; empty allowance → blocked; unvote after redemption disallowed.
- **Acceptance:** one vote per recognition; cost model enforced exactly; balances + ledger atomic; caps + self-vote rules hold; accurate tallies.

## Feature O — Points redemption (gift cards + store)

Members spend redeemable points on gift cards or store items. **Gift card:** denominations priced as `ceil(faceValue / pointValue)`; on redeem (row-locked): order + Paystack charge to company (no float) + gift-card tx + ledger `redeemed` + deliver. **Store:** see Feature P (no external payment). Price points at confirmation time so a `pointValue` change mid-session can’t be exploited.

- **Functions:** `getRedemptionCatalog`; `redeemForGiftCard`; `redeemForStoreItem`; `getMyRedemptions`.
- **Acceptance:** redeem only up to balance; gift-card charges company face value no float; failures refund points; store routes to Feature P; accurate history.

## Feature P — Company-managed store

Each company curates point-priced rewards (swag, PTO day, lunch with CEO, merch) with per-item fulfillment. `workspaceStoreProducts` (point price, optional stock, `fulfillmentMode` auto/approval) + `workspaceStoreRedemptions` (status lifecycle).

- **Functions:** admin `createStoreProduct` / `updateStoreProduct` / `archiveStoreProduct` / `reorderStoreProducts` / `uploadStoreProductImage`; `listStoreProducts`; `redeemStoreItem` (row-locked: balance + stock → decrement points + stock → auto-fulfil or queue); fulfillment queue `getFulfillmentQueue` / `approveRedemption` / `markFulfilled` / `rejectRedemption` (refunds points + restores stock).
- **Edge cases:** out of stock → blocked; reject → points + stock restored; archived item with pending redemptions still fulfillable; stock race → row lock; unlimited stock (`null`) → skip check.
- **Acceptance:** CRUD point-priced items with stock + per-item mode; redeem within balance + stock; auto fulfils instantly, approval queues; rejection refunds + restores; queue accurate.