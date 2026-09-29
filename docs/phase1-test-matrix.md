# Phase 1 correctness and tenant-isolation test matrix

Recorded: 2026-09-28  
Status: executable checks added; staging run and sign-off pending

## Automated coverage

| Area | Check | Evidence |
| --- | --- | --- |
| Gift claims | Two concurrent claims produce one winner, one loser, and one wallet credit | `pnpm phase1:integration` → `testGiftClaimRace` |
| Gift passwords | New scrypt hashes verify asynchronously; wrong and legacy passwords fail | `src/lib/gift-link.functions.test.ts` |
| Wallet credits | Two concurrent credits with the same reference produce one balance change and one ledger row | `pnpm phase1:integration` → `testWalletReplay` |
| Points ledger | Two concurrent transfers with the same reference produce one balance change and one ledger row | `src/lib/services/points.test.ts`, `pnpm phase1:integration` → `testPointsReplay` |
| Payment replay | Two signed deliveries complete payment once and create one fulfillment gift link | `pnpm phase1:webhook-replay` |
| Payment receipt | Two concurrent inserts for one provider event produce one receipt | `pnpm phase1:integration` → `testWebhookReceiptReplay` |
| Tenant member reads | A workspace member query returns only rows for the requested workspace | `pnpm phase1:integration` → `testTenantScopedMemberRead` |
| Tenant authorization policy | Owner/admin/manager/member permission boundaries remain explicit | `src/lib/permissions.ts` and security review below |

## Staging execution

The integration command is deliberately guarded. It needs a disposable
database, not the normal application database:

```powershell
$env:NODE_ENV = 'staging'
$env:PHASE1_DATABASE_URL = '<staging database URL>'
$env:PHASE1_BASELINE_URL = 'https://staging.example.com'
$env:PHASE1_WEBHOOK_SECRET = '<staging Paystack webhook secret>'
$env:PHASE1_CONFIRM = 'I_UNDERSTAND'
pnpm phase1:integration
pnpm phase1:webhook-replay
```

The runner creates uniquely named temporary records, uses real application
transactions, checks the post-conditions, and removes its records in a
`finally` block. It refuses production and refuses to use `DATABASE_URL`
implicitly.

## Required manual/API comparisons

Run these cases with the Phase 0 two-workspace fixture and record request ID,
status, error code/message, and before/after rows:

| Module | Alpha actor attempts | Expected result |
| --- | --- | --- |
| Teams | Read, update, add, remove, or lead a Beta team/member by ID | Not found or denied; no Beta row changes |
| Members | Change/remove a Beta member using an Alpha admin session | Not found or denied; no Beta row changes |
| Recognition | Publish to a Beta recipient or read a Beta nod | Denied or not found; no cross-tenant points/feed effects |
| Points | Transfer using a Beta member ID with Alpha workspace ID | Rejected; no ledger row |
| Bonuses | Give/approve/reject a Beta bonus from Alpha | Denied or not found; no budget/ledger changes |
| Awards | Nominate/vote/manage a Beta program from Alpha | Denied or not found; no nomination/vote changes |
| Redemptions | Redeem or fulfill a Beta store product/redemption from Alpha | Denied or not found; no stock/points changes |

## Exit evidence

Attach the integration output, the API comparison report, migration position,
and finance/security reviewer sign-off to `phase1-exit-report.md`. A passing
unit test without a staging run is not Phase 1 exit evidence.
