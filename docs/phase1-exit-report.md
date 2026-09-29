# Phase 1 exit report: correctness and tenant isolation

Date: 2026-09-28  
Status: implementation ready; staging evidence and finance/security sign-off
pending

## Delivered

- Existing transactional protections are covered by executable replay tests.
- Added points ledger workspace/idempotency unit coverage in
  `src/lib/services/points.test.ts`.
- Added gift password characterization coverage in
  `src/lib/gift-link.functions.test.ts`.
- Added guarded database integration checks for gift claims, wallet credits,
  points transfers, webhook receipts, and tenant-scoped member reads:
  `pnpm phase1:integration`.
- Added the [Phase 1 test matrix](./phase1-test-matrix.md).
- Added the [security and finance review](./phase1-security-review.md),
  including the PostgreSQL RLS decision.

## Exit gate

| Requirement | Evidence | Status |
| --- | --- | --- |
| Concurrent gift claims are safe | Integration runner output | Pending staging run |
| Payment replay and duplicate receipt are safe | `pnpm phase1:webhook-replay` plus receipt integration output | Pending staging run |
| Wallet and points ledger mutations are idempotent | Unit and integration output | Unit covered; staging pending |
| Cross-workspace tests pass for high-risk commands | API matrix output for teams, members, recognition, points, bonuses, awards, and redemptions | Pending staging run |
| RLS decision is reviewed | [phase1-security-review.md](./phase1-security-review.md) | Decision recorded; sign-off pending |
| Every financial mutation has owner, transaction, idempotency, audit, and recovery evidence | Ownership register, source review, replay output, Phase 0 recovery evidence | Pending reviewer sign-off |

Phase 1 cannot be marked complete from repository tests alone. The project
manager must attach staging output, the signed webhook replay comparison,
cross-workspace API results, and named finance/security approvals.

## Rollback

The new tests and review artifacts are additive. Disable the integration
runner and revert only the new test/docs files if necessary. Keep the existing
database constraints, receipts, idempotency keys, audit rows, and transaction
locks; they protect production data and do not require a migration rollback.
