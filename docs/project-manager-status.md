# Project manager phase status

Date: 2026-09-28

This is the delivery status for the phases in [systemdesign.md](../systemdesign.md).
`[x]` means the main implementation is present in the repository. Remaining
exit-gate work is listed separately; it must not be treated as complete merely
because the code exists.

## Completed implementation phases

- [x] Phase 1 — protect money and tenant boundaries.
  Gift-link claims are transactional and idempotent, password verification is
  awaited, team mutations are workspace-scoped, webhook receipts are
  persisted, and tenant/idempotency constraints are migrated.
- [x] Phase 2 — make background work reliable.
  Scheduled work and outbox work have dedupe keys, leases, atomic claims,
  retries, recovery, dead-letter states, and queue operations metrics.
- [x] Phase 4 — convert analytics to read models.
  Workspace, member, department, and team read models, refresh, backfill, and
  reconciliation paths are implemented.
- [x] Phase 5 — formalize platform APIs and operations.
  Versioned API routes, request IDs, idempotency, audit logs, tenant
  constraints, AI limits, webhook audit integration, and operations reporting
  are implemented.
- [x] Phase 6 — evaluate service extraction.
  The assessment is complete: keep the modular monolith and collect telemetry
  before considering an analytics worker extraction.

## Not fully implemented or not yet exit-gated

- [~] Phase 0 — baseline implementation delivered; exit evidence pending.
  The risk register, decision log, scheduler ownership record, behavior
  baseline, guarded staging fixture, baseline capture command, and recovery
  runbook are now recorded as standalone artifacts. A named project manager,
  staging concurrency run, production SLO measurements, and restore rehearsal
  still need operator sign-off.
- [~] Phase 1 — regression coverage implemented; exit evidence pending.
  Gift password, points replay, guarded database integration, webhook receipt,
  and tenant-read checks are now in the repository. The staging integration
  run, signed webhook replay comparison, full cross-workspace API matrix, and
  finance/security sign-off remain.
- [ ] Phase 2 — complete characterization coverage.
  The queue implementation is present, but every production scheduled job
  still needs a documented owner, retry policy, and focused replay test.
- [ ] Phase 3 — read scaling completion.
  Database-backed rate limits and indexes are implemented. Redis/edge caching,
  cache invalidation, cache telemetry, and the full staging p95 evidence are
  not complete. Cursor pagination exists for selected feeds but is not yet a
  documented standard for every high-volume read.
- [ ] Phase 5 — operational exit gate.
  External alert wiring and SLO dashboards remain deployment-specific; they
  must consume the operations and telemetry endpoints before this gate is
  complete.
- [ ] Phase 6 — actual service extraction.
  No independent service is approved or deployed. Extraction remains deferred
  until a candidate meets at least two gates for two consecutive weeks and has
  an owner, reviewer, runbook, health signal, reconciliation plan, and
  rollback plan.

## Project manager next actions

1. Assign the Phase 0 project manager/reviewers and run the staging baseline,
   fixture, rollback, and restore evidence.
2. Run `pnpm phase1:integration` against the disposable staging database and
   complete the Phase 1 API matrix and reviewer sign-offs.
3. Collect 14 days of telemetry and attach the operations response to the
   weekly gate review. Database migrations are current as of 2026-09-28.
4. Decide whether the Phase 3 cache work is justified by measured p95 data.
5. Keep the extraction decision closed until the Phase 6 gates are met.
