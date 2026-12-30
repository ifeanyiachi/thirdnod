# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev              # Dev server on port 3100
pnpm build            # Production build (Vite + Nitro → .output/)
pnpm start            # Run production build (node .output/server/index.mjs)
pnpm typecheck        # tsc --noEmit
pnpm lint             # ESLint
pnpm lint:fix         # ESLint --fix
pnpm test:unit        # Vitest (src/**/*.test.ts, node env, globals: true)
pnpm test:unit:watch  # Vitest watch mode
pnpm test:e2e         # Playwright
pnpm test:e2e:ui      # Playwright with UI mode
pnpm test:a11y        # axe-core a11y suite (public + authed routes; reports → test-results/a11y/)
pnpm db:generate      # Drizzle Kit generate migrations
pnpm db:push          # Push schema to Neon (no migration files)
pnpm db:migrate       # Run migration files
pnpm db:studio        # Drizzle Studio (local DB browser)
pnpm db:seed          # tsx --env-file=.env src/lib/db/seed.ts
```

Requires Node.js >= 22.12.0. Uses **pnpm** (not npm).

## Architecture

**TanStack Start v1** (React 19) with **Nitro** server, deployed to **Vercel** (builds the `vercel` preset when `VERCEL=1`) or a **VPS** (any other build produces the `node-server` preset; run with `pnpm start`). Crons are triggered externally by cron-job.org (`pnpm cron:setup`). File-based routing via TanStack Router.

### Stack layers

- **Routing/SSR**: TanStack Router + TanStack Start (`src/routes/`)
- **Server logic**: `createServerFn` from `@tanstack/react-start` — type-safe RPC, no manual API routes except auth
- **Database**: Drizzle ORM → Neon PostgreSQL (serverless HTTP driver `@neondatabase/serverless`)
- **Auth**: Better Auth with Drizzle adapter, email/password + Google OAuth, session cookie caching
- **Storage**: Cloudflare R2 via AWS S3 SDK (`src/lib/r2.ts`)
- **Email**: AWS SES with nodemailer SMTP fallback (`src/lib/email.ts`)
- **WhatsApp**: WasenderAPI (`src/lib/wasender.ts`), off without `WASENDER_API_KEY`. Queued in `nod_deliveries` and sent one at a time by `src/lib/services/whatsapp-dispatch.ts`
- **Styling**: Tailwind CSS v4 + shadcn/ui + Base UI. "Soft Luxe" warm palette (hex, light mode only). Plus Jakarta Sans for body and headings (one family; headings differ by type role: `text-title`, `text-headline`, …). Never use `text-sm`/`text-[11px]`-style sizes. Colours are tokens too: status text uses the `-strong` shade (`text-success-strong`, `text-destructive-strong`), small brand text uses `text-brand-strong`; no Tailwind palette colours or `[#hex]` for UI. Brand color: `#c2553a` (coral). **All tokens (colours, fonts, radius, type scale) are set in `src/lib/design/tokens.ts`**; `tokens.gen.css` is generated from it (`pnpm tokens:gen`, never edit by hand, and don't add colour vars to `styles.css`). `pnpm design:check` fails if off-system classes (`text-[11px]`, `[#hex]`, palette colours…) grow past `design-baseline.json`. See `DESIGN.md` for the full spec
- **Data fetching**: TanStack Query (staleTime: 60s, retry: 1)

### Path alias

`@/*` → `./src/*` (configured in tsconfig.json, resolved by Vite)

### Route structure and auth gating

Routes use **pathless layout routes** for access control via `beforeLoad`:

- `_auth/` — unauthenticated pages (login, signup, forgot-password, reset-password)
- `_protected/` — authenticated; checks `getSession()`, redirects to `/login` if no session
- `admin/` — catch-all redirect to dashboard (admin panel is a separate repo, see below)

### Server function pattern

All backend logic uses `createServerFn` in `src/lib/*.functions.ts` files. Routes call them in `loader` for SSR data or directly from components for mutations.

```typescript
// src/lib/example.functions.ts
export const getThings = createServerFn({ method: 'GET' }).handler(async () => {
  return db.select().from(things)
})

// src/routes/example.tsx
export const Route = createFileRoute('/example')({
  loader: () => getThings(),
  component: ExamplePage,
})

function ExamplePage() {
  const data = Route.useLoaderData()
}
```

### Database schema

Schema files in `src/lib/db/schema/` organized by domain (users, notes, shop, orders, etc.) with a barrel export in `index.ts`. Migrations output to `drizzle/`.

**Migration workflow (read before touching `drizzle/`):** `db:push` is unreliable here — it hangs on an unrelated interactive prompt — so migrations from `0023` onward are **hand-written raw SQL files** with **manually-added `drizzle/meta/_journal.json` entries** and **no meta snapshots** (`db:generate` is not used). Because of this:

- A new `.sql` file in `drizzle/` is **invisible to `db:migrate` until it is registered in `_journal.json`** (add an `{ idx, version: "7", when, tag }` entry; `when` must be greater than the previous entry's — the existing files increment by one day, `86400000` ms). A file that is not journaled will never be applied and will silently drift from the database.
- Make every migration **idempotent** (`CREATE TABLE/INDEX IF NOT EXISTS`, guarded `ALTER`) so the catch-up `db:migrate` on each environment is a safe no-op.
- `drizzle-kit` records each applied migration in `drizzle.__drizzle_migrations` as `sha256(<raw .sql file contents>)` + the journal `when` as `created_at`. To reconcile a database that already has the objects, insert that exact hash row rather than re-applying DDL.
- **Both repos share the same databases, one Neon project per environment**: production is project `thirdnodprod` (`lucky-leaf-07270418`, endpoint `ep-hidden-pond`); QA is the `qa` branch (endpoint `ep-proud-rain`) of project `thirdnod` (`flat-wave-38847787`). That project's own `production` branch (endpoint `ep-spring-waterfall`) was production until the first release and is no longer used. `.env`'s `DATABASE_URL` points at **qa**, with production as a commented line. **Never run `db:migrate` against production without explicit approval** — override `DATABASE_URL` to the production URL only for that run. After journaling a new migration, run `db:migrate` against **every** environment (qa and production) so none drifts.
- The previous project, `joynotes` (endpoints `ep-flat-sky` / `ep-dry-snow`), holds the data from before 2026-12-18. It was suspended for exceeding the Neon Free plan's 100 CU-hours per project per month.

### File uploads

`src/lib/upload.functions.ts` handles R2 uploads with Sharp for image optimization (resize, WebP conversion). Uses `PutObjectCommand` via `getR2Client()` from `src/lib/r2.ts`.

### Spec documents

`knowledge/` contains 6 detailed specification documents (PRD, database schema, implementation guide, admin spec, tech stack, pre-launch checklist). Reference these when implementing new features.

### Admin panel

The admin panel is a **separate repo**: `C:\Users\M0906\Documents\Projects\thirdnodco\thirdnodadmin`. All admin UI pages, admin components, and `admin-*.functions.ts` files belong there — never in this repo. Both repos share the same Neon database. Non-admin wallet/credit operations (e.g. `creditWallet`, `debitWallet`) that are called by webhooks or user-facing flows stay here.

### Key conventions

- Server functions live in `src/lib/<domain>.functions.ts`, not in route files
- UI components use shadcn/ui patterns in `src/components/ui/`
- Icons from `lucide-react`
- CSS utility: `cn()` from `src/lib/utils.ts` (clsx + tailwind-merge)
- Unused vars prefixed with `_` (ESLint configured)

## Rules

These rules apply to every task in this project unless explicitly overridden.
Bias: caution over speed on non-trivial work. Use judgment on trivial tasks.

1. **Think Before Coding** — State assumptions explicitly. If uncertain, ask rather than guess. Push back when a simpler approach exists. Stop when confused.
2. **Simplicity First** — Minimum code that solves the problem. Nothing speculative. No features beyond what was asked. No abstractions for single-use code.
3. **Surgical Changes** — Touch only what you must. Clean up only your own mess. Don't "improve" adjacent code, comments, or formatting. Match existing style.
4. **Goal-Driven Execution** — Define success criteria. Loop until verified. Don't follow steps blindly — define success and iterate independently.
5. **Read Before You Write** — Before adding code, read exports, immediate callers, shared utilities. If unsure why code is structured a certain way, ask.
6. **Checkpoint After Every Significant Step** — Summarize what was done, what's verified, what's left. Don't continue from a state you can't describe back. Stop and restate.
7. **Fail Loud** — "Completed" is wrong if anything was skipped silently. "Tests pass" is wrong if any were skipped. Default to surfacing uncertainty, not hiding it.
