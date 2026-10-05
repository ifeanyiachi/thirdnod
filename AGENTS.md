# AGENTS.md

**Canonical project guidance lives in [`CLAUDE.md`](./CLAUDE.md)** — read it first. It covers the stack, commands, routing/auth gating, the server-function pattern, the schema layout, the separate admin repo, conventions, and the project Rules. Everything there applies to every agent working in this repo.

This file repeats only the one rule that is easiest to violate and most expensive to get wrong.

## Database migrations — do not skip

`db:push` is unreliable here (it hangs on an unrelated interactive prompt), so migrations from `0023` onward are **hand-written raw SQL files** with **manually-added `drizzle/meta/_journal.json` entries** and **no meta snapshots** (`db:generate` is not used).

- A new `.sql` file in `drizzle/` is **invisible to `db:migrate` until it is registered in `_journal.json`** — add an `{ idx, version: "7", when, tag }` entry whose `when` is greater than the previous entry's (existing files increment by one day, `86400000` ms). An unjournaled file never applies and silently drifts from the database.
- Make every migration **idempotent** (`CREATE TABLE/INDEX IF NOT EXISTS`, guarded `ALTER`) so catch-up runs are safe no-ops.
- `drizzle-kit` records each applied migration in `drizzle.__drizzle_migrations` as `sha256(<raw .sql file contents>)` + the journal `when` as `created_at`. To reconcile a DB that already has the objects, insert that exact hash row rather than re-applying DDL.
- One shared Neon database, two branches: `production` (endpoint `ep-flat-sky`, the default in `.env`) and `staging` (endpoint `ep-dry-snow`). **Never run `db:migrate` against production without explicit approval** — `.env`'s `DATABASE_URL` points at production, so override it to the staging URL for staging runs. After journaling a new migration, run `db:migrate` against **every** environment so none drifts.
