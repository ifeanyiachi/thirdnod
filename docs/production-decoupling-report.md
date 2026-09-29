# Production decoupling report

Date: 2026-09-28

## Executive recommendation

Do not split Thirdnod into several networked services before launch. Do not leave the current internal coupling unchanged either.

Adopt a production-grade modular architecture now:

1. Define domain ownership and dependency rules inside the existing application.
2. Move cross-domain work onto versioned commands and outbox events.
3. Give each future service a module-owned schema, migration set, and operational contract.
4. Extract only the first module that demonstrates a distinct workload or failure domain.

This gives the system service boundaries from the beginning without introducing distributed transactions, duplicated authentication, and operational overhead before they create value.

## Findings from the current codebase

### The application is highly coupled at the database boundary

The codebase has approximately 39 schema files, 48 function files, and about 380 TanStack server functions. Database access is imported directly by dozens of domain functions and API/cron routes. The schema barrel exports every table through one shared surface.

This makes the current code a monolith in the architectural sense, even when individual files have useful names. A future service cannot safely extract a module while it can import and mutate another module's tables directly.

### Transport and business logic are mixed

Many `createServerFn` handlers perform input validation, authentication, authorization, database queries, transactions, side effects, and email dispatch in one function. This is convenient for the current application, but it makes the same use case difficult to expose through HTTP, a worker, or a separate service.

The target shape is:

`route/server function → application command/query → domain policy → repository or port`

The transport layer should not know table joins, provider SDK details, or transaction choreography.

### The database is the strongest shared dependency

The application uses one Neon connection and a shared public schema. Recognition, points, workspace membership, orders, wallets, payments, analytics, notifications, and administration all rely on the same database boundary.

This is currently valuable for atomic money and tenant operations. It is also the main obstacle to independent deployment. A service split before ownership and transaction boundaries are explicit would turn database coupling into network coupling without improving correctness.

### Asynchronous boundaries already exist, but need formal contracts

Scheduled events, outbox events, webhook receipts, analytics refreshes, and cron routes provide the right direction. Analytics already has the best extraction seam: an idempotent read-model refresh with replayable outbox work.

The event contracts still need versioning, ownership, retention rules, and consumer observability before an external worker can safely depend on them.

### Payments should remain transactional until a stronger boundary exists

Paystack receipt handling updates payments and orders, then may create gift links or fulfill wishlist items. Points and wallet mutations also depend on atomic database state. These flows should remain together until a durable command/outbox contract and reconciliation process exist.

Splitting payments first would add the highest risk: duplicate charges, lost fulfillment, inconsistent balances, and difficult reconciliation.

## Target production architecture

Use one deployable application initially, with these module boundaries:

| Module | Owns | Allowed dependencies | Future deployment candidate |
| --- | --- | --- | --- |
| Identity and access | users, sessions, workspace membership, permissions | shared kernel | No; keep central initially |
| Recognition | nods, feed, reactions, comments, points commands | identity ports, event bus | Possible later |
| Commerce | orders, payments, wallets, gift links, fulfillment | identity ports, event bus | Only with reconciliation |
| Notifications | notification records, email commands, provider delivery | event bus, template port | Yes, after delivery volume or failure isolation requires it |
| Analytics | read models, engagement snapshots, refresh jobs | versioned events and source read access | First likely extraction |
| Platform and operations | migrations, health, audit, rate limits, queue control | all module contracts | No; keep central initially |

These are code and ownership boundaries first. They do not need to become separate processes immediately.

## Rules to implement now

### 1. Establish module-owned interfaces

Each module should expose commands, queries, events, and types from an `application` or `public` entry point. Other modules must not import its schema files or internal functions.

For example:

```text
modules/recognition/public.ts
modules/recognition/application/create-recognition.ts
modules/recognition/domain/
modules/recognition/infrastructure/
modules/recognition/schema/
```

The existing server functions and API routes become thin adapters over these application commands.

### 2. Replace direct cross-module writes with commands

A module may read another module through a query port or published projection. It must not update another module's tables directly.

Examples:

- Recognition requests a points transfer through a points command.
- Commerce emits `payment.completed.v1`; gift-link fulfillment consumes it.
- Recognition emits `recognition.published.v1`; notifications and analytics consume it.
- Analytics reads source facts through event payloads and controlled backfill queries.

### 3. Make events versioned and operationally complete

Every event should contain:

- `eventId`, `eventType`, `eventVersion`, and `occurredAt`.
- `producer`, `aggregateType`, and `aggregateId`.
- `workspaceId` where applicable.
- A schema-validated payload.
- Idempotency and retry metadata.

Consumers must record processing state, attempt count, last error, and completion time. Unknown event versions must go to a visible dead-letter path rather than being silently ignored.

### 4. Separate read models from transactional writes

Analytics should not become the source of truth for recognition, points, payments, or membership. It should consume durable facts and rebuild from a known source range. The current analytics read models and backfill command are the correct foundation.

### 5. Introduce database ownership before database separation

Keep one Neon database initially, but assign table ownership by module. Add module-specific migration directories or clearly tagged migration groups, and enforce review ownership for cross-module schema changes.

The next database hardening step is least-privilege roles or schema grants for worker/service credentials. The migration owner may retain broader privileges; runtime modules should not use the migration owner credential.

### 6. Standardize reliability at every boundary

Every command and event consumer needs:

- An idempotency key or deterministic dedupe key.
- A timeout and retry policy.
- Structured logs with request ID, event ID, workspace ID, and actor ID.
- Audit behavior for money, permissions, points, and administration.
- A replay or reconciliation procedure.

## Extraction sequence

### Stage 1: harden boundaries in the monolith

Do this before launching:

- Create module entry points and prohibit direct schema imports across modules.
- Move recognition, commerce, notification, and analytics use cases behind application services.
- Version outbox and webhook payloads.
- Add contract tests for commands and events.
- Add load tests for authenticated reads, recognition creation, queue processing, analytics refresh, and Paystack receipt handling.

### Stage 2: extract analytics as a worker, not a full service

The first extraction should be the analytics worker because it already has:

- Replayable read-model refreshes.
- Idempotent date-window processing.
- A natural asynchronous boundary.
- Low need for synchronous user-facing responses.

Run it as a separately deployed worker while it continues to use a controlled read-only source connection and a write connection limited to analytics tables. Keep the application as the command and operations owner.

### Stage 3: extract notification delivery if telemetry justifies it

Move only provider delivery and retry handling first. Keep notification intent creation in the application. The worker consumes `notification.requested.v1`, writes delivery attempts, and emits `notification.delivered.v1` or `notification.failed.v1`.

### Stage 4: consider commerce extraction last

Only extract payment and fulfillment processing after the system has durable payment commands, webhook deduplication, ledger reconciliation, provider timeout handling, and an operator-approved recovery procedure.

## Decision gates

Keep a module in the monolith unless at least two conditions hold for two consecutive weeks:

- It has a distinct sustained compute or database profile.
- Its queue or latency SLO requires independent scaling.
- It needs an independent release cadence.
- Its incidents need isolation from web requests.
- It has a named owner and reviewer.
- It has versioned contracts, replay, reconciliation, and independent health metrics.

Current Neon evidence supports waiting: 1 active scheduled event, 0 active outbox events, 0 unprocessed payment webhooks, and analytics populated through 2026-09-28. This is a clean baseline, but it is not enough production traffic to justify a distributed split.

## Final advice

Production-grade from the onset means enforcing boundaries, observability, idempotency, rollback, and least privilege now. It does not require paying the cost of networked services before the workload, ownership, and failure domains exist.

The right posture is therefore:

**Decouple the architecture now. Keep the deployment unified until measured evidence makes extraction safer than the modular monolith.**
