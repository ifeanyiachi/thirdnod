# Production operations

This document defines the first Phase 5 operating contract for Thirdnod.

## Service objectives

- API availability: 99.9% per calendar month, excluding planned maintenance.
- Read API latency: p95 below 500 ms for authenticated workspace reads.
- Payment webhook acknowledgement: p95 below 2 seconds. The webhook must return after durable receipt; non-critical work belongs in the queue.
- Queue freshness: the oldest pending scheduled or outbox event stays below 15 minutes.
- Analytics freshness: daily read models are refreshed by 02:00 UTC and can be replayed for any date range.
- Extraction telemetry: retain at least two weeks of module samples before making a deployment-shape decision.

## Health check

`GET /api/v1/health` checks application reachability and the Neon connection. It returns a request ID in the `x-request-id` header and in `meta.requestId`.

Authenticated workspace integrations use these versioned contracts:

- `GET /api/v1/workspaces/{workspaceId}/members`
- `GET /api/v1/workspaces/{workspaceId}/analytics`
- `POST /api/v1/workspaces/{workspaceId}/recognitions` with a required `Idempotency-Key`
- `GET /api/v1/workspaces/{workspaceId}/audit-logs` for workspace administrators
- `GET /api/v1/workspaces/{workspaceId}/operations` for queue, payment-webhook, and analytics freshness metrics

All responses use the `{ data, meta: { requestId } }` envelope. Mutating recognition requests are replay-safe and reject reuse of a key with a different request body.

## Deploy and rollback

1. Run `pnpm lint` and the relevant test suite.
2. Run `pnpm db:migrate` against the deployment database.
3. Deploy the application.
4. Call `/api/v1/health` and inspect the queue metrics endpoint or cron logs.
5. If the deployment fails, roll back the application version first. Do not roll back an applied database migration unless the migration has an explicit down plan.

## Queue recovery

- Scheduled work and outbox work are processed by `/api/cron/process-queue`.
- A leased event returns to pending after lease expiry when it remains below its attempt limit.
- Events that reach the attempt limit move to `dead_letter` and appear in queue alerts.
- Analytics read models can be rebuilt with `pnpm tsx --env-file=.env src/lib/db/backfill-analytics.ts`.
- The operations endpoint exposes pending and dead-letter counts, oldest pending work, unprocessed payment webhooks, the latest analytics date, and rolling 14-day module telemetry. Alert when queue age exceeds 15 minutes, payment webhook acknowledgement breaches 2 seconds, or analytics misses the 02:00 UTC refresh target.

## Incident evidence

Use the request ID from the response header to correlate API logs, audit logs, webhook receipts, and provider calls. Payment webhooks create an `audit_logs` record after the receipt is processed. Never log payment secrets, provider signatures, or decrypted API keys.
