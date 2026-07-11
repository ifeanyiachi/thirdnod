# Teams — Roadmap & Open Decisions

Parent: Thirdnod for Teams · Migration summary, build order, and the decisions that need a human call before/while building.

## Migration

One migration introduces everything (or split into two if points lands in a later cycle):

- **Features A–L:** 5 enums + `notificationTypeEnum` extension; columns on `workspaceMembers` (managerMemberId, dateOfBirth, employmentStartDate, whatsappOptIn, status) and `workspaces` (autoCelebrate*, celebrationMode, allowDonationRewards); tables `workspaceValues`, `noteValueTags`, `milestoneEvents`, `charities`, `donations`, `workspaceIntegrations`.
- **Features M–P (points):** 6 enums + `rewardTypeEnum` / `notificationTypeEnum` extensions; columns on `workspaces` (recognitionMode, pointValue, monthlyPointsAllowance, voteCostMode, maxVotesPerRecognition, pointsExpireMonths) and `workspaceMembers` (pointsAllowanceRemaining, pointsRedeemableBalance, pointsAllowancePeriodStart, pointsEarnedLifetime); tables `pointsTransactions`, `recognitionVotes`, `workspaceStoreProducts`, `workspaceStoreRedemptions`.

Run `pnpm db:generate` → `pnpm db:migrate`. Export new tables from `schema/index.ts`.

## Build order

1. **Foundation** — migration + extract/share `requireWorkspaceAdmin/Manager` + directory enrichment (Feature H, minus bulk import).
2. **Core loop** — Feature A (recognition) + C (values). Product becomes usable.
3. **Points economy** — Feature M (points + allowances) + N (voting). The mechanic this is built around; lands early.
4. **Wall & leaderboard polish** — Feature G (with points + vote tallies).
5. **Redemption** — Feature P (company store) → O (points → gift cards) → cash rewards D (budgets) → E (gift cards) → F (donations). Store-only redemption is the simplest no-float path and ships before any Paystack reward flow.
6. **Manager layer** — Feature B + bulk import (Feature H remainder). Unlocks real org onboarding.
7. **Automation** — Feature I (milestones). Recurring engagement.
8. **Analytics** — Feature J (incl. outstanding-points liability). Buyer-facing proof.
9. **WhatsApp** — Feature K. The differentiator.
10. **Slack/Teams** — Feature L, phased. Mid-market credibility.

**Milestones:** items 1–4 are a credible internal MVP (points + store, fully no-float, no payment integration needed); 1–8 is a sellable product; 9 is the wedge; 10 is the upmarket unlock.

## Open decisions & compliance flags

- **No-float charge timing (must confirm).** Spec charges the company per reward at send/redeem time via Paystack with no held balance. Confirm pay-per-reward (cleanest for AML) vs. pre-paid credit terms/invoicing (a receivable, still no float). Affects Features D–F + O.
- **Points monetary value & liability.** `pointValue` makes outstanding redeemable points a real liability (Σ balances × pointValue). Is it a firm cash commitment (every point honoured as a gift card) or symbolic (points only buy company-fulfilled store items)? Safest launch = **store-only redemption** until the gift-card-at-redemption flow is confirmed.
- **Points expiry.** Set `pointsExpireMonths` default (e.g. 12 months) to cap accumulating liability, or never-expire for goodwill.
- **Departing members’ balances.** Forfeit, force-redeem before offboarding, or pay out.
- **Vote cost default.** Shipping `voteCostMode='allowance'` (votes spend the voter’s allowance); free modes uncap liability when `pointValue` is real.
- **Unredeemed gift cards.** Nothing pre-held, so no stranded Thirdnod funds. Decide expire-and-credit-back (Guusto-style) vs. leave issued.
- **DOB sensitivity.** Sensitive personal data — store month/day usage where possible, restrict visibility to admins/managers, allow member opt-out of birthday celebrations.
- **Pooled vs. per-employee budgets.** MVP per-employee; confirm if manager-pooled needed for first customers (fast follow via `managerMemberId`).
- **Self-recognition.** Blocked by default; expose as a setting if asked.
- **Timezone for automation.** MVP one daily milestone scan (UTC); per-workspace locale later.
- **SSO/SCIM.** Deferred; revisit on first mid-market deal. `workspaceIntegrations` + email identity leave room.