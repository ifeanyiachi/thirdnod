# Phase 0 risk register

Recorded: 2026-09-28  
Status: open until the named project manager and reviewers are assigned

This is the working risk register for the decoupling project. A risk is not
closed because an implementation exists; it is closed only when the evidence
and owner sign off are linked in the phase exit report.

| ID | Risk | Severity | Owner | Reviewer | Mitigation | Due date | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R-001 | A module refactor changes a financial or tenant authorization outcome. | P0 | Backend lead — unassigned | Security reviewer — unassigned | Run the multi-workspace fixture and Phase 1 concurrency/cross-tenant characterization suite before moving code. | Before Phase 1 starts | Open |
| R-002 | An applied migration cannot be rolled back safely with the application deployment. | P0 | DevOps/platform owner — unassigned | Tech lead — unassigned | Use additive migrations, application-first rollback, and the restore rehearsal in `phase0-recovery-procedures.md`. | Before first production refactor | Open |
| R-003 | A cron route is deployed without an owner, retry policy, or alert. | P1 | Project manager — unassigned | Tech lead — unassigned | Keep `phase0-cron-inventory.md` synchronized with `vercel.json`; run `pnpm phase0:check` in CI. | Before Phase 2 starts | Open |
| R-004 | Baseline traffic or latency is too small to support an extraction decision. | P1 | Data/platform lead — unassigned | Tech lead — unassigned | Capture 14 days of telemetry and attach the staging load-test report; treat missing data as unknown, not as zero. | Before Phase 8 decision | Open |
| R-005 | A staging fixture does not model shared users and suspended members across tenants. | P1 | Backend lead — unassigned | Security reviewer — unassigned | Seed the deterministic fixture with `pnpm phase0:seed-fixture` against a disposable staging database and verify the membership counts. | Before Phase 1 exit | Open |
| R-006 | A provider or webhook replay produces a duplicate credit, fulfillment, or notification. | P0 | Commerce lead — unassigned | Finance and security reviewers — unassigned | Preserve request IDs, receipts, idempotency keys, and transaction behavior in the baseline; add replay tests in Phase 1. | Before Commerce changes | Open |
| R-007 | Recovery depends on undocumented credentials or an untested backup. | P0 | DevOps/platform owner — unassigned | Tech lead — unassigned | Store the runbook with the deployment system, run a restore rehearsal, and record evidence without committing secrets. | Before first production refactor | Open |

## Ownership rule

Role placeholders are intentional until a person is named. Phase 0 cannot pass
its exit gate while a P0/P1 row has an unassigned owner or reviewer.

## Update protocol

Every change records the date, status transition, owner, reviewer, mitigation,
and evidence link. Do not delete a risk; mark it accepted, mitigated, or closed
with the approving reviewer.
