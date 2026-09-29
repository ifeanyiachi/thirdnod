# Phase 0 decision log

Recorded: 2026-09-28

| ID | Decision | Rationale | Owner | Reviewer | Revisit |
| --- | --- | --- | --- | --- | --- |
| D-001 | Keep the system as a modular monolith on one Neon PostgreSQL database. | Current workload and failure domains do not justify distributed transactions or deployment overhead. | Tech lead — unassigned | Senior systems architect — unassigned | Phase 8 gates |
| D-002 | Treat public API routes, cron routes, and webhook routes as compatibility adapters during refactors. | Stable transport contracts make behavior comparisons and rollback possible. | Tech lead — unassigned | Product owner — unassigned | Before each adapter migration |
| D-003 | Use additive database migrations and roll back application code before considering a down migration. | Application rollback is safer than reversing a migration that may already be used by old and new code. | DevOps/platform owner — unassigned | Tech lead — unassigned | Every migration review |
| D-004 | Use deterministic, namespaced Phase 0 fixture records only in a disposable staging database. | Repeatable IDs make cross-workspace comparisons and concurrent tests reproducible without touching production data. | Backend lead — unassigned | Security reviewer — unassigned | Before Phase 1 fixture expansion |
| D-005 | Capture response metadata and latency, not production payloads or secrets, in baseline evidence. | Baselines need to be diffable and safe to commit. | Project manager — unassigned | Security reviewer — unassigned | Baseline review |
| D-006 | Do not mark Phase 0 complete until a named project manager and reviewers approve the evidence. | The exit gate explicitly requires accountable ownership; a repository cannot infer a person. | Product owner — unassigned | Tech lead — unassigned | Phase 0 exit |

New decisions use the following fields:

```text
ID:
Date:
Decision:
Context:
Options considered:
Chosen option:
Consequences:
Owner:
Reviewer:
Evidence:
Revisit trigger:
```
