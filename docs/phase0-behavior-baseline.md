# Phase 0 behavior baseline

Recorded: 2026-09-28  
Runtime evidence: run `$env:PHASE0_BASELINE_URL = 'https://staging.example.com'; pnpm phase0:capture-baseline` against staging; the
generated JSON belongs in `docs/evidence/phase0-baseline.json` and must not
contain production payloads or secrets.

## Stable transport observations

The capture command records status, content type, request ID presence, safe
error code/message, response keys, and duration for these cases:

| Request | Expected current contract | Why it matters |
| --- | --- | --- |
| `GET /api/v1/health` | `200`, `{ data, meta }`, request ID header | Reachability and database health |
| `GET /api/v1/workspaces/{fixture}/members` without session | `401`, error code `UNAUTHORIZED`, message `Authentication required` | Authentication boundary |
| `GET /api/v1/workspaces/{fixture}/analytics` without session | `401`, error code `UNAUTHORIZED`, message `Authentication required` | Analytics authorization boundary |
| `POST /api/v1/workspaces/{fixture}/recognitions` without `Idempotency-Key` | `400`, error code `BAD_REQUEST` | Mutating request contract and replay safety |
| `GET /api/cron/process-queue` without cron secret | `401`, `Unauthorized` | Scheduler deployment control |
| `POST /api/webhooks/paystack` without signature | `401`, `Missing signature` | Provider authentication boundary |

The exact measured status and duration are evidence, not assumptions. If a
comparison changes, record the reason in the decision log before accepting the
new behavior.

## Critical transaction behavior to characterize before refactoring

- Gift-link claim: one claim succeeds, a concurrent second claim fails, and
  the gift is not credited twice.
- Payment webhook: the same provider event is acknowledged repeatedly but
  transitions the payment/order and fulfillment at most once.
- Wallet and points ledger: the same idempotency key or ledger key creates one
  balance mutation and one audit trail.
- Workspace authorization: an active member can access only their workspace;
  a suspended member and a member from another workspace are denied.
- Recognition publish: the product response, points mutation, audit record,
  and post-commit side effects preserve their current transaction boundary.

Each characterization case must capture request ID, status, stable error
message/code, rows or balances before and after, and whether a retry changed
the result. Do not store passwords, payment signatures, access tokens, or full
user payloads in evidence.

## Runtime baseline fields

The staging evidence must include at least:

- authenticated-read p50/p95/p99 and error rate;
- recognition-write p50/p95/p99 and error rate;
- queue oldest age, pending count, failed count, and dead-letter count;
- webhook acknowledgement p50/p95/p99 and error rate;
- analytics refresh duration and latest refreshed date;
- database CPU/connection saturation and slow-query sample;
- deployed commit, database migration journal position, fixture version, and
  measurement window.

Missing production traffic is recorded as `unknown`, never as zero.
