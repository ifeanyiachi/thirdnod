# Phase 0 migration, rollback, backup, and restore procedures

These procedures are the minimum release controls for the modular-monolith
refactor. They are documentation-only in Phase 0 and must be rehearsed in
staging before Phase 0 exits.

## Migration and deploy

1. Record the current commit, migration journal position, database URL name
   (never the URL), and a health/operations baseline.
2. Take or verify a provider snapshot and a logical backup according to the
   Neon retention policy. Record timestamp, region, retention, and operator.
3. Run `pnpm lint`, `pnpm typecheck`, `pnpm check:boundaries`, and the targeted
   unit/e2e characterization suite.
4. Apply migrations with `pnpm db:migrate` using the deployment connection.
5. Deploy the application and verify `/api/v1/health`, request IDs, queue age,
   webhook status, and the critical-flow smoke tests.
6. Record the deployment commit, migration position, checks, and approver.

## Application rollback

1. Stop promotion and preserve logs, request IDs, and the failed deployment
   identifier.
2. Roll back the application to the last known-good commit first.
3. Re-run health, authorization, financial idempotency, queue, and webhook
   smoke checks.
4. Do not reverse an applied migration just to match the old application. Keep
   additive columns/tables in place unless the tech lead and database owner
   approve a tested down migration.
5. Disable new consumers or cron routes if they can create duplicate side
   effects; do not delete pending or dead-letter work.

## Backup and restore rehearsal

1. Restore a provider snapshot or logical backup into a new, isolated staging
   database. Never restore over production as a first test.
2. Apply only migrations known to be present at the backup timestamp.
3. Run the Phase 0 fixture seed and compare row counts for users, workspaces,
   memberships, scheduled/outbox events, webhook receipts, and financial
   ledgers against the recorded backup inventory.
4. Start the last known-good application against the restored database and run
   health plus the characterization suite.
5. Record restore duration, missing-row count, failed checks, and the approving
   reviewer. Destroy the temporary restore only after the evidence is stored.

## Incident evidence and secrets

Never commit database URLs, credentials, payment signatures, access tokens,
password hashes, or full production payloads. Correlate requests with the
request ID and keep provider/audit/queue IDs. The project manager links the
backup, restore, deployment, and rollback evidence from the phase exit report.
