# Extraction readiness report

Date: 2026-09-28

## Purpose

This follow-on to Phase 7 makes the extraction gates measurable without
introducing a second deployment or database.

## Delivered

- Added persisted `operational_metric_samples` owned by Platform.
- Recorded queue-run, analytics-refresh, and payment-webhook durations.
- Added rolling 14-day sample summaries with average, p95, maximum, success
  count, and sample count to the operations endpoint.
- Kept telemetry best-effort so a metrics write cannot change product
  behavior or financial outcomes.

## Gate interpretation

The operations response is evidence collection, not an automatic extraction
trigger. Reopen the Phase 6 decision only when one candidate has at least two
gates satisfied for two consecutive weeks, including an owner, reviewer,
runbook, health signal, and rollback plan.

No service extraction is approved by this change.

## Rollback

Roll back the application first if telemetry causes an issue. The telemetry
writer is non-critical and can be disabled independently. The migration is
additive; leave the table in place unless a reviewed down migration is
required.
