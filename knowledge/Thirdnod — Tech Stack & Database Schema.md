# Thirdnod — Tech Stack & Database Schema

**Version:** 1.0

**Last Updated:** May 21, 2026

**Parent Document:** Thirdnod PRD

---

# 1. Overview

The stack is designed to launch at zero infrastructure cost (domain name only), using free tiers of proven services. Every component is chosen to be easily portable to a Docker-based self-hosted setup on Hetzner VPS (~$5/month) when the product outgrows free tiers.

The full-stack framework is **TanStack Start**, built on TanStack Router (type-safe routing), **Vite** (bundler), and **Nitro** (server engine). Nitro abstracts the deployment target — the same codebase deploys to Vercel serverless on launch and to a plain Node.js/Bun server on Hetzner later, with zero application code changes. Only a single config line changes.

---

# 2. Stack Summary

| Layer | Technology | Hosting | Cost |
| --- | --- | --- | --- |
| Framework | TanStack Start v1 (React) | — | $0 |
| Bundler | Vite | — | $0 |
| Server Engine | Nitro | — | $0 |
| Deployment | Vercel (free tier) | Vercel | $0 |
| Database | PostgreSQL | Neon (free tier) | $0 |
| ORM | Drizzle ORM | — | $0 |
| Authentication | Better Auth | Self-hosted in app | $0 |
| File Storage | Cloudflare R2 (S3-compatible) | Cloudflare (free tier) | $0 |
| Email | AWS SES | AWS (free tier: 3,000/month) | $0 |
| Payments | Paystack + Stripe | — | Transaction fees only |
| Background Jobs | Nitro Scheduled Tasks | Vercel Cron (auto-generated) | $0 |
| Image Generation | Satori + Sharp | Vercel serverless | $0 |
| CDN | Cloudflare | Cloudflare (free tier) | $0 |
| Monitoring | Vercel Analytics + BetterStack | Free tiers | $0 |
| UI Components | shadcn/ui + Tailwind CSS v4 | — | $0 |
| Data Fetching | TanStack Query | — | $0 |

**Total monthly cost: $0** (plus domain ~$10–15/year)

---

# 3. Key Architecture Decisions

## 3.1 TanStack Start + Nitro

TanStack Start uses Nitro as its server layer. Nitro compiles the application to different **presets** — Vercel serverless, Node.js server, Bun, Cloudflare Workers, and more. The application code is identical across presets; only the `vite.config.ts` preset changes.

Nothing in the application code is Vercel-specific — not the cron jobs, not the server functions, not the routing. When moving to Hetzner, change `preset: 'vercel'` to `preset: 'node'` and deploy.

## 3.2 Type-Safe Routing

Thirdnod has 30+ routes across four domains:

- **Public:** `/wall`, `/n/:noteId`, `/u/:username`, `/group/:groupId`
- **Auth:** `/login`, `/signup`, `/forgot-password`, `/reset-password`, `/verify-email`
- **Dashboard:** `/dashboard`, `/dashboard/drafts`, `/dashboard/scheduled`, `/dashboard/received`, `/dashboard/groups`
- **Admin:** `/admin/...` (15+ sub-routes for content, moderation, orders, analytics)

With TanStack Router, every `<Link to="/n/$noteId" params={{ noteId }}>` is fully typed. Route params, search params, and loader data are inferred — a typo in a route path or a missing param is a compile-time error, not a production 404.

## 3.3 Server Functions

TanStack Start uses `createServerFn` for backend logic. Server functions are type-safe RPC calls from client to server — no manual `fetch('/api/...')` wiring.

**Example — fetching a note:**

**For webhooks and external callbacks** (Paystack, Stripe, Better Auth) that require raw HTTP endpoints, TanStack Start supports **server routes** — file-based handlers that receive the raw Request object:

## 3.4 Better Auth Integration

Better Auth has a first-class TanStack Start integration with a dedicated `tanstackStartCookies` plugin that handles cookie management in the SSR context:

**Route protection** uses TanStack Router's `beforeLoad`:

## 3.5 Scheduled Tasks & Cron Jobs

Nitro has built-in scheduled task support. On Vercel, it **automatically generates** the `vercel.json` cron configuration at build time — no manual setup. On a self-hosted Node/Bun server, it uses the `croner` engine to run the same schedules in-process.

Secure cron endpoints by setting the `CRON_SECRET` environment variable on Vercel.

## 3.6 OG Image Generation (Satori)

Satori converts JSX to SVG. It's a standalone library that works in any server environment. Combined with Sharp for PNG conversion, it runs in a TanStack Start server route:

Used for note preview PNGs, social sharing OG images, and the download-as-PNG feature.

## 3.7 Data Fetching with TanStack Query

TanStack Query is integrated into TanStack Start via the router context. Route loaders prefetch data on the server; the client picks up the hydrated cache automatically:

This gives SSR'd HTML for SEO (public wall, note pages, profiles) **plus** client-side cache, background refetches, and optimistic updates for the dashboard and note creator — all from the same data fetching layer.

## 3.8 SSR for Public Pages

Thirdnod' SEO-critical pages (Wall of Gratitude, note view, public profiles) are server-rendered by default. The `loader` runs on the server during SSR and on the client during navigation. OG meta tags are set per-route:

---

# 4. Project Structure

```
thirdnod/
├── src/
│   ├── routes/                 ← TanStack file-based routes
│   │   ├── __root.tsx          ← Root layout
│   │   ├── index.tsx           ← Landing page
│   │   ├── wall.tsx            ← Public wall
│   │   ├── n/
│   │   │   └── $noteId.tsx     ← Note view (SSR + OG tags)
│   │   ├── u/
│   │   │   └── $username.tsx   ← Public profile
│   │   ├── _auth/              ← Auth layout (pathless)
│   │   │   ├── login.tsx
│   │   │   ├── signup.tsx
│   │   │   ├── forgot-password.tsx
│   │   │   └── verify-email.tsx
│   │   ├── _protected/         ← Authenticated layout (pathless)
│   │   │   ├── dashboard/
│   │   │   │   ├── index.tsx
│   │   │   │   ├── drafts.tsx
│   │   │   │   ├── scheduled.tsx
│   │   │   │   ├── received.tsx
│   │   │   │   └── groups.tsx
│   │   │   ├── create/
│   │   │   │   └── index.tsx   ← Note creator (split pane)
│   │   │   └── settings.tsx
│   │   ├── _admin/             ← Admin layout (pathless, role-gated)
│   │   │   ├── index.tsx       ← Admin dashboard
│   │   │   ├── users.tsx
│   │   │   ├── moderation.tsx
│   │   │   ├── assets.tsx
│   │   │   ├── shop/
│   │   │   ├── gifts/
│   │   │   ├── delivery/
│   │   │   └── analytics.tsx
│   │   └── api/                ← Server routes (webhooks, images)
│   │       ├── auth/$.ts       ← Better Auth handler (catch-all)
│   │       ├── webhooks/
│   │       │   ├── paystack.ts
│   │       │   └── stripe.ts
│   │       └── notes/
│   │           └── $noteId/
│   │               └── image.ts ← Satori OG image
│   ├── components/             ← Shared UI components (shadcn/ui)
│   ├── lib/
│   │   ├── auth.ts             ← Better Auth config
│   │   ├── auth.client.ts      ← Better Auth client
│   │   ├── db/
│   │   │   ├── index.ts        ← Drizzle client
│   │   │   └── schema/         ← All table schemas
│   │   ├── storage.ts          ← Cloudflare R2 utility
│   │   └── email.ts            ← AWS SES utility
│   ├── server/                 ← Server functions (createServerFn)
│   │   ├── notes.ts
│   │   ├── gifts.ts
│   │   ├── shop.ts
│   │   ├── cart.ts
│   │   ├── users.ts
│   │   ├── wall.ts
│   │   ├── wins.ts
│   │   ├── notifications.ts
│   │   ├── moderation.ts
│   │   └── admin/
│   │       ├── users.ts
│   │       ├── assets.ts
│   │       ├── shop.ts
│   │       ├── gifts.ts
│   │       ├── delivery.ts
│   │       └── analytics.ts
│   ├── schemas/                ← Zod validation (shared client + server)
│   └── types/                  ← TypeScript types
├── tasks/                      ← Nitro scheduled tasks
│   ├── notes/
│   │   └── publish-scheduled.ts
│   └── gifts/
│       └── sync-catalog.ts
├── server.ts                   ← Nitro server entry
├── public/                     ← Static assets
├── vite.config.ts              ← TanStack Start + Nitro + React
├── drizzle.config.ts
├── tailwind.config.ts
├── tsconfig.json
└── package.json
```

---

# 5. Scaling Path: Docker on Hetzner

When Thirdnod outgrows Vercel free tier, the application moves to a self-hosted Docker setup on Hetzner VPS (~$5/month). Application code does not change — only hosting configuration.

**Steps:**

1. Change one line in `vite.config.ts`: `preset: 'vercel'` → `preset: 'node'` (or `'bun'`).
2. `vite build` → produces `.output/server/index.mjs` — a plain Node.js/Bun server.
3. Add a `Dockerfile` (~10 lines) and `docker-compose.yml` with PostgreSQL containers.
4. Swap Neon connection string for local PostgreSQL on Hetzner.
5. Nitro's `croner` engine runs scheduled tasks in-process — no external cron service needed.
6. Optionally add **pg-boss** (open-source, uses existing PostgreSQL as a job queue) for durable background jobs with retries and backoff.
7. Add Caddy as reverse proxy with automatic SSL.
8. Point DNS to Hetzner.
9. Deploy.

**Post-scaling stack additions:**

| Component | Technology |
| --- | --- |
| Job Queue (durable) | pg-boss (uses existing PostgreSQL) |
| Real-time | Server-Sent Events via Nitro |
| Reverse Proxy | Caddy (auto-SSL) |
| Hosting | Hetzner VPS CX22 (~$5/month) |

---

# 6. Technology Rationale

**TanStack Start** — Type-safe routing across 30+ routes catches broken links at compile time. Native TanStack Query integration gives the note creator's live preview, dashboard lists, and cart instant caching/refetch. Vite-based build is fast. No vendor lock-in — Nitro deploys anywhere.

**Nitro** — The deployment abstraction layer. Compiles to Vercel serverless, Node.js, Bun, or Cloudflare Workers from the same codebase. Built-in scheduled tasks with native Vercel Cron integration (auto-generates config at build time).

**TanStack Query** — Automatic cache management, background refetches, optimistic updates. The note creator's live preview benefits from local cache mutations. Dashboard lists use infinite queries with cursor pagination. Gift card catalog uses stale-while-revalidate for responsive browsing.

**Satori + Sharp** — Open-source image generation. Converts JSX to SVG to PNG. Used for note preview images, social sharing OG images, and download-as-PNG feature. Framework-agnostic — works in any server environment.

**Drizzle ORM** — Lightweight, TypeScript-native, generates clean SQL, excellent migration tooling. No magic or bloat.

**Better Auth** — Open-source, self-hosted auth library. Runs on your own database. No vendor lock-in, no monthly fees, no user limits. Supports Google and Apple social login. Has a dedicated TanStack Start integration (`tanstackStartCookies` plugin).

**Neon PostgreSQL** — Standard PostgreSQL with generous free tier (0.5GB storage, 190 compute hours/month). Zero vendor lock-in — `pg_dump` to migrate anywhere. Drizzle queries work identically on Neon, Hetzner self-hosted, or any managed Postgres.

**Cloudflare R2** — S3-compatible object storage with zero egress fees. Free tier: 10GB storage, 10M reads, 1M writes/month. Uses standard S3 SDK — swapping providers is a config change.

**AWS SES** — $0.10 per 1,000 emails after free tier. Excellent deliverability. New accounts start in sandbox mode (verified addresses only) — request production access by explaining use case.

**Paystack** — Nigerian/African payments. Local payment methods (bank transfers, USSD, local cards). 1.5% + ₦100 per local transaction.

**Stripe** — International payments. 2.9% + 30¢ per transaction.

---

# 7. Considerations

**TanStack Start is v1:** The framework reached v1 stable in March 2026. The underlying TanStack Router has been production-hardened since early 2024 and is widely adopted. The application logic lives in framework-agnostic layers (Drizzle, Better Auth, Satori, payment SDKs), so the business logic is not coupled to the framework.

**React Server Components:** RSC support is in development for TanStack Start and planned as a v1.x addition. For Thirdnod, this is not blocking — SSR with TanStack Query's server-side prefetching achieves the same SEO and performance goals for public pages, and the interactive pages (note creator, dashboard, admin) don't benefit from RSC.

**Nitro Scheduled Tasks are experimental:** The tasks API is behind an experimental flag. On Vercel, Nitro auto-generates standard Vercel Cron config (which is stable). On a self-hosted server, pg-boss provides durable job scheduling using the existing PostgreSQL database as a fallback.

---

# 8. Database Schema

*See separate document: Thirdnod — Database Schema*

---

# 9. API Structure

## 9.1 Design Principles

- Server functions (`createServerFn`) for all application logic — type-safe, no manual endpoint wiring.
- Server routes for external integrations that need raw HTTP (webhooks, OG images, auth handler).
- Consistent response patterns via server function return types.
- Role-based access control via `beforeLoad` on pathless layout routes (public, authenticated, admin, super_admin).
- Pagination on all list queries using cursor-based pagination.
- Rate limiting on public endpoints.
- Input validation using Zod schemas (shared between frontend and server functions).

## 9.2 Server Function Groups

- **Notes** — CRUD, publishing, scheduling, duplicating, downloading
- **Reactions** — Toggle reactions on notes and wins
- **Responses** — Recipient responses to notes
- **Claims** — Recipient claim flow
- **Group Notes** — Create, contribute, manage, publish
- **Wall** — Public wall listing, search, filtering
- **Users** — Profiles, settings, visibility
- **Wins** — CRUD, reactions
- **Gifts** — Gift card catalog browsing, purchasing
- **Shop** — Product listing, cart, checkout
- **Cart** — Unified cart management
- **Checkout** — Payment processing, order creation
- **Notifications** — User notifications, preferences
- **Upload** — File uploads (images, audio) to R2
- **Admin** — User management, moderation, notes management, gift provider config, catalog curation, shop products, categories, orders, shipping, discounts, delivery management, design assets, fonts, templates, analytics, platform settings, feature flags, email templates, social media connections

## 9.3 Server Routes (raw HTTP)

- `/api/auth/$` — Better Auth catch-all handler
- `/api/webhooks/paystack` — Paystack payment confirmation webhook
- `/api/webhooks/stripe` — Stripe payment confirmation webhook
- `/api/notes/$noteId/image` — Satori OG image generation

---

# 10. Infrastructure Diagram

*To be designed — visual architecture diagram showing how all components connect.*