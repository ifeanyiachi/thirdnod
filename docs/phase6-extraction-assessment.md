# Phase 6 extraction assessment

Date: 2026-09-28

## Decision

Keep Thirdnod as a modular monolith. Do not extract a service yet.

The candidate modules have clear internal boundaries, but they do not yet have independent scaling pressure, deployment ownership, or failure domains. They all share the Neon database, application authentication, the queue processor, and the Vercel deployment.

## Current evidence

The Phase 5 operating check found:

- 1 active scheduled event.
- 0 active outbox events.
- 0 unprocessed payment webhooks.
- Analytics read models populated through 2026-09-28.
- No audit rows yet; the audit path is ready, but production mutation volume is not yet sufficient to measure it.

This is a healthy baseline, not evidence that a separate service would improve reliability or cost.

## Candidate review

### Analytics workers

Keep in the monolith for now. The analytics refresh already has a replayable outbox event, an idempotent backfill, and dedicated read models. It is the strongest future extraction candidate because batch refreshes may develop a different scaling profile from interactive requests.

Extract only when measured refresh duration, queue age, or database load affects the web SLO. Preserve the current outbox event contract as the handoff boundary.

### Notification delivery

Keep in the monolith for now. Email and notification handlers still depend on application templates, workspace data, and the shared queue. Extraction would add provider credentials, retry ownership, and delivery observability before there is evidence of a separate failure domain.

Extract when delivery volume or provider latency requires independent worker scaling, or when notification incidents need to be isolated from web requests.

### Payment and fulfillment processing

Keep in the monolith for now. Paystack receipt handling, orders, wallets, gift links, and audit records rely on atomic database state. A premature split would create dual-write and reconciliation risk.

Extract only after payment volume or compliance ownership requires an independent deployment, and only with a durable command/outbox contract plus reconciliation reports.

## Re-evaluation gates

Review this decision weekly using the operations endpoint and deployment telemetry. Reopen extraction when one candidate meets at least two of these conditions for two consecutive weeks:

- Queue freshness or analytics freshness misses its Phase 5 SLO.
- The candidate consumes a distinct and sustained share of database or compute capacity.
- It needs a release cadence independent of the web application.
- Its incidents require isolation from the web request path.
- A named owner and reviewer can operate it independently.

## Next action

Keep the modular boundaries explicit, collect two weeks of queue, analytics, notification, and payment telemetry, and revisit this assessment with measured data. The first likely extraction, if the gates are met, is an analytics worker behind the existing outbox contract.
