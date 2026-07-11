# Teams — Phased Implementation Plan

Parent: Thirdnod for Teams · The **Roadmap** page gives the build order + decisions; this page is the engineer-facing how: each phase’s schema slice, server functions (files), background jobs, dependencies, test gate, and what ships at the end. Schema details live on the **Drizzle Schema** page; UI details on the **UI Implementation** page.

## Ground truth (what exists today)

- **Routes:** `_protected/workspace.$slug.tsx` (layout) + `dashboard`, `wall`, `leaderboard`, `members`, `notes.new`, `notes.$noteId`, `settings`. Public `workspace-invite.$token`, `workspace-join.$token`.
- **Server fns:** `workspace.functions.ts` (members, roles, invites, join links, domains), `workspace-notes.functions.ts` (`saveWorkspaceNote`, `getWorkspaceWallNotes`, `getWorkspaceNote`, `getWorkspaceDashboardStats`, `getWorkspaceLeaderboard`).
- **Components:** `workspace/{member-picker, workspace-sidebar, workspace-switcher}`.
- **Guards:** `requireWorkspaceMember` (duplicated in two files), `requireWorkspaceAdmin`.

Each phase ships independently and leaves `main` releasable. Estimates are rough engineering effort, not calendar.

## Phase 0 — Foundation & migration (~0.5–1 wk)

**Goal:** schema in place, shared guards, enriched directory. No user-visible feature yet.

- **Schema:** apply the full migration (Drizzle Schema page). Decide split: ship A–L + M–P together, or A–L now and M–P with Phase 2. `pnpm db:generate` → review SQL → `pnpm db:migrate`. Export all tables from `schema/index.ts`.
- **Refactor:** extract `requireWorkspaceMember` / `requireWorkspaceAdmin` into `src/lib/workspace-auth.ts`; add `requireWorkspaceManager`; update both existing callers.
- **Directory enrichment:** add `managerMemberId`, `dateOfBirth`, `employmentStartDate`, `status` handling to `getWorkspaceMembers` / member update fns.
- **Test gate:** migration applies clean on a branch DB; existing workspace tests green; guard unit tests for member/manager/admin.
- **Ships:** nothing user-facing; unblocks everything.

## Phase 1 — Core recognition loop (~1–1.5 wk)

**Goal:** members recognize teammates with values; posts hit the wall. **Features A, C.**

- **Schema slice:** `workspaceValues`, `noteValueTags` (already migrated in P0).
- **Server fns:** new `workspace-values.functions.ts` (`listValues`, `createValue`, `updateValue`, `archiveValue`, `reorderValues`); extend `workspace-notes.functions.ts` → `createRecognition` (note + recipient member + value tags + receipt notification + delivery fan-out) and `getRecognitionFeed` (value/department/from/to filters). `reactToRecognition` / `respondToRecognition` wrappers.
- **Jobs:** none.
- **Deps:** P0.
- **Test gate:** recognize a member with N values → appears on wall, recipient notified; self-recognition blocked; recipient-left blocked. Unit + one e2e (Playwright) happy path.
- **Ships:** a working internal recognition wall with company values — usable by a design-partner team with zero rewards.

## Phase 2 — Points economy & voting (~1.5–2 wk)

**Goal:** the points mechanic. **Features M, N.**

- **Schema slice:** `pointsTransactions`, `recognitionVotes`, points columns on `workspaces`/`workspaceMembers`.
- **Server fns:** new `workspace-points.functions.ts` — `getMyPoints`, `getPointsLedger`, `awardPoints` (internal, row-locked, called inside `createRecognition` when mode ≠ cash), `voteOnRecognition` / `unvoteRecognition` / `getRecognitionVoters`, admin `setPointsPolicy` / `adjustPoints`. Extend `createRecognition` with `pointsAwarded`.
- **Jobs:** **period-reset job** (`grantAllowances` + optional `expireRedeemablePoints`) — net-new daily cron route `api/cron/points` (protected by secret; Vercel Cron). Shares the reset cadence with Phase 3 cash budgets.
- **Deps:** P1.
- **Test gate:** ledger always reconciles to cached balances; concurrent give/vote never over-gives (row-lock test); allowance resets; `voteCostMode` enforced; double-vote blocked.
- **Ships:** points + voting fully working — still **no money movement** (redemption comes next), so this is the safe, no-float milestone.

## Phase 3 — Redemption & company store (~2 wk)

**Goal:** members spend points; companies fund rewards. **Features P, O, then cash D/E/F.**

- **Schema slice:** `workspaceStoreProducts`, `workspaceStoreRedemptions` (+ reuse `orders`/`payments`/`giftCardTransactions`, `charities`/`donations`).
- **Server fns:** new `workspace-store.functions.ts` (admin CRUD + `redeemStoreItem` + fulfillment queue `getFulfillmentQueue`/`approveRedemption`/`markFulfilled`/`rejectRedemption`); new `workspace-redemption.functions.ts` (`getRedemptionCatalog`, `redeemForGiftCard`, `getMyRedemptions`). Then cash budgets: new `workspace-budget.functions.ts` (`getMyBudget`, `checkBudget`, `reserveAndRecordUsage`, `releaseUsage`, admin policy) and `workspace-donations.functions.ts`.
- **Order within phase:** **store first** (no external payment → fully no-float), then points→gift-card (Paystack charge to company at redemption), then cash-funded gift/donation.
- **Deps:** P2 (points), and confirmed answers to the no-float / pointValue decisions (Roadmap page).
- **Test gate:** redeem within balance + stock; auto vs approval fulfillment; reject refunds points + restores stock; gift-card redemption charges company face value, failure refunds points; budget overspend blocked under concurrency.
- **Ships:** end-to-end reward loop — the product is now sellable.

## Phase 4 — Org structure & onboarding (~1 wk)

**Goal:** real company onboarding. **Feature B + Feature H remainder.**

- **Server fns:** `setMemberManager`, `getMyTeam`, `getManagerDashboard` (new `workspace-team.functions.ts`); `bulkImportMembers`, `getDirectory`, `listDepartments`, `updateMemberAdminProfile` (new `workspace-import.functions.ts` + extend `workspace.functions.ts`).
- **Deps:** P0 (manager column), P1.
- **Test gate:** CSV import → per-row report, managers linked by email, seats respected; manager sees only reports; org-cycle rejected.
- **Ships:** an admin can onboard a whole company from a spreadsheet in minutes.

## Phase 5 — Automation & analytics (~1.5 wk)

**Goal:** recurring engagement + buyer-facing proof. **Features I, J.**

- **Server fns:** `runMilestoneScan` (new `workspace-milestones.functions.ts`); new `workspace-analytics.functions.ts` (`getAnalyticsOverview`, `getValueBreakdown`, `getPeopleInsights`, `getBudgetReport`, + points liability).
- **Jobs:** net-new daily cron route `api/cron/milestones` (Vercel Cron, secret-protected). Reuse `createRecognition` for auto-posts.
- **Deps:** P1 (recognition), P2 (points metrics), P0 (dates).
- **Test gate:** one milestone event per person per occasion (idempotent re-run); notify vs auto-post; missing dates skip; analytics numbers match seeded fixtures; small-team % suppression.
- **Ships:** birthdays/anniversaries run themselves; admins get an Insights dashboard.

## Phase 6 — Channels (~1.5–2 wk, phased)

**Goal:** the WhatsApp wedge, then Slack/Teams. **Features K, L.**

- **K (WhatsApp):** `src/lib/whatsapp.ts` (provider-agnostic; Meta Cloud API or Termii/Africa’s Talking) + approved templates; `setWhatsAppOptIn`; hook into the delivery fan-out in `createRecognition` + milestone job; record in `noteDeliveries`.
- **L (Slack/Teams):** `workspaceIntegrations` connect/disconnect (OAuth routes under `api/integrations/`); Phase-1 outbound channel posting hooked into the same fan-out; Phase-2 inbound `/recognize` slash command later.
- **Deps:** P1 (delivery fan-out exists).
- **Test gate:** consented member receives via WhatsApp, non-consented falls back, every attempt logged, opt-out immediate; Slack connect → recognitions post to channel; disconnect stops.
- **Ships:** the differentiator (WhatsApp) and mid-market credibility (Slack/Teams).

## Cross-phase practices

- **One feature flag per phase** (e.g. `recognitionMode` already gates points UI). Keep Teams behind a workspace capability check so consumer Thirdnod is untouched.
- **Money flows always transactional + row-locked**; every points/budget mutation writes a ledger row in the same tx.
- **Test pyramid:** Vitest units for ledger/budget/guard logic; Playwright e2e for each phase’s happy path; a reconciliation test that sums `pointsTransactions` and asserts it equals cached balances.
- **Migrations** via `db:generate` + `db:migrate` (never `db:push`) for anything shipping.