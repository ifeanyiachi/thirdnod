# Phase 0 cron ownership and deployment inventory

Recorded: 2026-09-28  
Source of truth: `vercel.json` plus the route files under
`src/routes/api/cron/`

All entries run in UTC through the Vercel deployment. The current transport
uses the shared cron secret; each handler must remain safe to retry according
to the policy below. `pnpm phase0:check` verifies that the configured and
implemented route sets do not drift.

| Route | Schedule | Responsibility | Owner | Retry policy | Alert |
| --- | --- | --- | --- | --- | --- |
| `/api/cron/process-queue` | `*/5 * * * *` | Scheduled events and outbox work | Platform owner — unassigned | Queue lease/retry; inspect dead letters | Oldest pending > 15 min or dead letters > 0 |
| `/api/cron/stale-orders` | `*/10 * * * *` | Expire stale orders and restore stock/credit | Commerce lead — unassigned | Re-run after failure; verify order/payment reconciliation | Failed run or stale pending orders > 30 min |
| `/api/cron/gift-link-expiry` | `0 * * * *` | Expire gift links | Commerce lead — unassigned | Re-run next hour; claims are conditional | Failed run or expired links not advancing |
| `/api/cron/credit-expiry` | `15 * * * *` | Expire store credits | Commerce lead — unassigned | Re-run next hour; ledger writes must be idempotent | Failed run or credit ledger mismatch |
| `/api/cron/highlight-publish` | `*/5 * * * *` | Publish scheduled highlights | Recognition lead — unassigned | Re-run next interval; no duplicate publication | Failed run or overdue scheduled highlights |
| `/api/cron/highlight-unpin` | `*/5 * * * *` | Unpin expired highlights | Recognition lead — unassigned | Re-run next interval; update is conditional | Failed run or expired pins remain |
| `/api/cron/highlight-budget-reset` | `0 0 * * *` | Reset highlight budgets | Recognition lead — unassigned | Re-run next UTC day after checking partial writes | Failed run or budget invariant mismatch |
| `/api/cron/bonus-budget-reset` | `30 * * * *` | Reset bonus budgets | Recognition lead — unassigned | Re-run next interval; inspect affected workspaces | Failed run or budget invariant mismatch |
| `/api/cron/expiry-notifications` | `0 9 * * *` | Notify about expiring items | Notifications lead — unassigned | Re-run next day; notification dedupe required | Failed run or notification backlog |
| `/api/cron/milestones` | `0 8 * * *` | Milestones, cards, reminders, and milestone points | Recognition lead — unassigned | Re-run after checking milestone/points ledger | Failed run or duplicate points |
| `/api/cron/manager-nudges` | `0 10 * * 1` | Manager engagement nudges | Notifications lead — unassigned | Re-run next Monday; frequency caps apply | Failed run or nudge backlog |
| `/api/cron/points` | `0 0 * * *` | Grant recurring points allowances | Points lead — unassigned | Re-run after checking allowance period and ledger | Failed run or allowance/ledger mismatch |
| `/api/cron/group-nudges` | `0 */6 * * *` | Group-recognition nudges | Notifications lead — unassigned | Re-run next interval; frequency caps apply | Failed run or nudge backlog |
| `/api/cron/streak-reminder` | `0 14 * * *` | Streak reminders | Notifications lead — unassigned | Re-run next day; frequency caps apply | Failed run or duplicate reminders |
| `/api/cron/award-cycles` | `0 * * * *` | Award nominations, voting, reminders, and expiry | Recognition lead — unassigned | Re-run next hour; inspect award state transitions | Failed run or duplicate award transition |
| `/api/cron/engagement-snapshots` | `0 0 * * 0` | Weekly engagement snapshots and alerts | Analytics lead — unassigned | Re-run after verifying date boundary | Missing weekly snapshot or duplicate alert |
| `/api/cron/analytics-read-models` | `30 1 * * *` | Refresh analytics read models | Analytics lead — unassigned | Re-run for the affected date; use backfill for ranges | Latest metric date misses 02:00 UTC |

## Deployment controls

- The deployment must publish the route and its schedule together.
- `CRON_SECRET` is required in production and must not be logged.
- Operators record start time, end time, status, error, affected date or
  workspace, and any replay action in the deployment/operations log.
- Queue-backed work is preferred for non-critical side effects. A cron retry
  must not create a second financial mutation.
- Any new cron route requires a row here, a named owner and reviewer, a retry
  policy, and an alert before it is enabled.
