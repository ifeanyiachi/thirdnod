# Phase 1 security and finance review

Recorded: 2026-09-28  
Status: implementation review recorded; named reviewer sign-off pending

## Controls reviewed

- Gift-link password verification awaits scrypt and retains constant-time
  comparison for scrypt and legacy hashes.
- Gift claims lock the link row, conditionally transition `pending` to
  `claimed`, and perform wallet crediting in the same transaction.
- Wallet credits/debits lock the wallet, re-check the idempotency reference
  after the lock, and use a unique `(reference_type, reference_id, type)`
  constraint.
- Points transfers lock the workspace member, include workspace ID in the
  lookup/update, re-check the idempotency reference, and use the composite
  ledger uniqueness constraint.
- Paystack receipts use a unique provider/event ID before payment transition;
  duplicate events return success without repeating fulfillment.
- API idempotency keys include a request hash and reject reuse with a different
  body; audit records carry the actor, workspace, action, and request ID.
- Teams, members, recognition, bonuses, awards, and redemptions resolve the
  active workspace before reading or mutating workspace-owned records.

## RLS decision

PostgreSQL RLS is not enabled in this phase. The application uses a pooled
connection and does not yet establish a transaction-scoped tenant identity
that every query—including background jobs and provider webhooks—can safely
consume. Enabling RLS without that context would either break legitimate work
or encourage unsafe bypass roles.

The current compensating controls are application authorization, explicit
workspace predicates, composite tenant-consistency constraints where the
schema supports them, unique idempotency constraints, transaction locks, and
audit/replay evidence. RLS remains a Phase 3/7 decision after a request-scoped
database context, worker role model, migration plan, and bypass audit are
designed and load-tested.

## Sign-off

| Review | Owner | Reviewer | Evidence | Status |
| --- | --- | --- | --- | --- |
| Financial mutation and replay safety | Commerce lead — unassigned | Finance reviewer — unassigned | Phase 1 integration output and webhook replay report | Pending |
| Tenant isolation and authorization | Backend lead — unassigned | Security reviewer — unassigned | API cross-workspace matrix | Pending |
| Migration and recovery | DevOps/platform owner — unassigned | Tech lead — unassigned | Phase 0 restore/rollback rehearsal | Pending |

No Phase 1 exit claim should be made until each row has a named reviewer and
an evidence link.
