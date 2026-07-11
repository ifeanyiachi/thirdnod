# Teams — UI Implementation

Parent: Thirdnod for Teams · Frontend spec: routes, components, navigation, and per-feature screens. Built on the existing TanStack Router + shadcn/ui surface. Behavior/data live on the **Feature Specifications** page.

## Stack & conventions

- **Routing:** TanStack Router file-based under `src/routes/_protected/workspace.$slug/`. Layout route `workspace.$slug.tsx` already renders the sidebar + switcher and loads `getWorkspaceSession`. Data via route `loader` (SSR) + TanStack Query (staleTime 60s).
- **UI kit:** shadcn/ui + Base UI in `src/components/ui/` (today: badge, button, card, dropdown-menu, input, label, rich-text-editor, separator, skeleton, tabs). Tailwind v4. Icons `lucide-react`. Brand coral `oklch(0.61 0.17 25)`. Style merge via `cn()`.
- **Workspace components:** `workspace/{member-picker, workspace-sidebar, workspace-switcher}` already exist — extend these, don’t replace.
- **Every screen ships three states:** loading (Skeleton), empty (illustration + primary CTA), error (retry). Mobile-first; the recognition + redeem flows must work on a phone.

## shadcn/ui components to add

The new screens need primitives not yet in `ui/`: **dialog** (compose + redeem modals), **select**, **table** (directory, fulfillment queue, ledger), **avatar**, **tooltip**, **progress** (budget/allowance bars), **command** (member typeahead), **toast/sonner** (action feedback), **alert-dialog** (destructive confirms), **chart** (analytics — add Recharts). Add via the shadcn CLI to match existing patterns.

## Navigation / information architecture

Extend `workspace-sidebar.tsx`. Member-visible vs. role-gated items:

| Nav item | Route | Visibility |
| --- | --- | --- |
| Home / Dashboard | `workspace.$slug/dashboard` | all (exists) |
| Wall | `workspace.$slug/wall` | all (exists) |
| Leaderboard | `workspace.$slug/leaderboard` | all (exists) |
| My Wallet | `workspace.$slug/wallet` | all (points mode) — new |
| Redeem / Store | `workspace.$slug/store` | all (points mode) — new |
| My Team | `workspace.$slug/team` | manager+ — new |
| Insights | `workspace.$slug/insights` | manager/admin — new |
| People | `workspace.$slug/members` | all view, admin manage (exists) |
| Fulfillment | `workspace.$slug/fulfillment` | admin/manager — new |
| Settings | `workspace.$slug/settings` | admin (exists, expand to tabs) |

A persistent **“Recognize” button** lives in the workspace header/sidebar (opens the compose dialog from anywhere). A **points balance pill** (allowance + redeemable) sits in the header in points/hybrid mode.

## Per-feature UI

**A · Recognition (extend `notes.new.tsx` → a dialog).** New `RecognitionComposer` dialog: `MemberPicker` (reuse) → message (reuse `rich-text-editor`) → `ValueChips` (multi-select) → optional `RewardPicker` (points amount + gift card / donation / store, gated by balance) → live preview card → send. Feed card component shows author/recipient, value chips, reward + points + vote badges.

**C · Values.** Settings tab `ValuesManager` (CRUD + drag reorder, emoji + color pickers). `ValueChip` component reused on composer, feed, analytics.

**M · Points wallet.** New `wallet.tsx`: two `progress`/stat cards (allowance remaining this period, redeemable balance), lifetime earned, and a `PointsLedgerTable` (paginated). Header `PointsBalancePill`.

**N · Voting.** `VoteButton` on each feed card — shows tally + voter avatars (`avatar` stack + `tooltip`); in allowance mode shows cost (“Vote · 1 pt”) and disables when allowance is empty.

**O/P · Redeem & store.** New `store.tsx` with `tabs`: **Gift cards** (`RedemptionCatalog`, denominations priced in points, affordability vs balance) and **Company store** (`StoreGrid` of point-priced items, stock badges). `RedeemDialog` confirms cost + re-prices at confirm. `redemptions` history view. Admin store CRUD under Settings (`StoreProductForm`, image upload reusing the logo-upload pattern, per-item auto/approval toggle).

**P · Fulfillment.** New `fulfillment.tsx`: `FulfillmentQueue` table (filter by status) with approve / mark-fulfilled / reject (reject = `alert-dialog` confirm, auto-refund).

**D/E/F · Cash rewards.** In hybrid/cash mode the `RewardPicker` adds gift-card + donation tabs; admin budget policy + charities live in Settings tabs (`BudgetPolicyForm`, `CharityManager`). Budget remaining shown as a `progress` bar in the composer.

**B · Manager.** New `team.tsx`: report list with last-recognized + a “recognition gap” badge; quick-recognize shortcut (opens composer pre-filled). Admin assigns managers in the People table.

**H · Directory & import.** Expand `members.tsx`: `table` with role/department/manager/milestone columns + filters; `BulkImportWizard` (upload → column-map → validation preview → confirm → per-row result). Admin inline edit of role/manager/dates.

**I · Milestones.** Dashboard widget `UpcomingMilestones` (this week); milestone notifications carry a one-tap “Celebrate” deep link that opens the composer pre-filled. Settings toggles for birthdays/anniversaries + notify vs auto-post.

**J · Insights.** New `insights.tsx`: KPI cards (participation %, volume, reward spend, **outstanding points liability**), trend chart, values bar chart, leaderboards, recognition-gaps list, department filter + date-range picker, CSV export. Manager view scoped to their team. Use Recharts.

**G · Wall & leaderboard.** Extend existing `wall.tsx` (value/department filter chips, reward/points/vote badges) and `leaderboard.tsx` (window + scope toggles: most points given/received, most-voted). Public opt-in wall = a new public route `w.$slug.wall.tsx` respecting `hiddenFromWall`.

**K/L · Channels.** Settings → Integrations tab: WhatsApp opt-in (member profile `WhatsAppOptIn` with number verify) + admin Slack/Teams `IntegrationCard` (connect via OAuth, pick default channel, disconnect).

## Settings, restructured into tabs

`settings.tsx` becomes tabbed (reuse `tabs`): **General** (name, logo, brand color, public-wall + leaderboard toggles — exists), **Economy** (recognitionMode, pointValue, monthly allowance, vote cost, budget policy, expiry), **Values**, **Store**, **Charities**, **Celebrations** (milestones), **Integrations**, **People policy** (join link, domains, seats — exists).

## New routes summary

| New route | Purpose | Gate |
| --- | --- | --- |
| `workspace.$slug/wallet` | points balances + ledger | member |
| `workspace.$slug/store` | redeem: gift cards + company store | member |
| `workspace.$slug/team` | manager’s reports + gaps | manager |
| `workspace.$slug/insights` | analytics | manager/admin |
| `workspace.$slug/fulfillment` | store redemption queue | admin/manager |
| `w.$slug.wall` (public) | opt-in employer-branding wall | public |

## New components summary

`RecognitionComposer`, `RewardPicker`, `ValueChips` / `ValueChip` / `ValuesManager`, `PointsBalancePill`, `PointsLedgerTable`, `VoteButton`, `RedemptionCatalog`, `StoreGrid` / `StoreProductForm`, `RedeemDialog`, `FulfillmentQueue`, `BudgetPolicyForm`, `CharityManager`, `BulkImportWizard`, `UpcomingMilestones`, analytics chart cards, `IntegrationCard` / `WhatsAppOptIn`. Place under `src/components/workspace/`.