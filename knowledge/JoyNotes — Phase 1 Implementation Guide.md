# JoyNotes — Phase 1 Implementation Guide

**Version:** 1.0

**Last Updated:** May 21, 2026

This document breaks down every step needed to build and launch JoyNotes Phase 1 (Version 1). Steps are ordered by dependency — each step builds on the one before it. Estimated timelines assume a solo developer working full-time.

\---

# Phase 1 Overview

Phase 1 delivers the complete consumer product: authentication, dashboard, note creator with live preview, note customization, delivery (email, WhatsApp, SMS, social media), group notes, gift card store, JoyNotes shop, unified cart and checkout, reactions and responses, public Wall of Gratitude, public profiles, Wins, scheduled sending, templates, audio notes, sharing/download, physical delivery ordering, content moderation, the full admin panel, and user settings.

# Required Node.js Version

TanStack Start requires **Node.js ≥ 22.12.0** for development and production environments. Verify with `node --version` before starting.

\---

# Step 1: Project Setup and Infrastructure

**Estimated time: 1–2 days**

## 1.1 Initialize the Project

Create a new TanStack Start project at the root folder

Select TanStack Start (with SSR), TypeScript, and Tailwind CSS when prompted.



Set up project folder structure:

```
src/
  routes/           → TanStack file-based routes
    \_\_root.tsx      → Root layout (providers, TanStack Query)
    \_auth/          → Auth layout (pathless, unauthenticated)
    \_protected/     → Authenticated layout (pathless, session-gated)
    \_admin/         → Admin layout (pathless, role-gated)
    api/            → Server routes (webhooks, images, auth)
  components/       → Shared UI components
  lib/              → Utilities, database, auth config
  server/           → Server functions (createServerFn)
  schemas/          → Zod validation schemas
  types/            → TypeScript type definitions
tasks/              → Nitro scheduled tasks
server.ts           → Nitro server entry
```

Set up TanStack Query in the root route:

* Initialize Git repository
* Create `.env` with placeholder environment variables
* Add `.gitignore` with: `node\_modules`, `.output`, `.nitro`, `.tanstack`, `.vinxi`, `.env`, `dist`
* Push to GitHub

## 1.2 Set Up Neon PostgreSQL

* Create Neon account and project
* Create a development branch (Neon supports database branching)
* Copy the connection string to `.env`
* Install Drizzle ORM:
* Create `drizzle.config.ts` configuration file
* Create the initial schema files in `src/lib/db/schema/`
* Run first migration

## 1.3 Set Up Cloudflare R2

* Create Cloudflare account
* Create an R2 bucket (e.g., `joynotes-assets`)
* Generate R2 API tokens (access key + secret key)
* Install AWS S3 SDK:
* Create a reusable R2 upload utility in `src/lib/storage.ts`
* Test uploading and retrieving a file

## 1.4 Set Up Vercel Deployment

* Connect GitHub repo to Vercel
* Vercel auto-detects TanStack Start via the Nitro plugin — no additional config needed
* Add environment variables in Vercel project settings
* Verify automatic deployment on push to main branch
* Verify preview deployments on pull requests

## 1.5 Set Up Cloudflare DNS

* Purchase domain (if not done already)
* Add domain to Cloudflare
* Point nameservers to Cloudflare
* Configure DNS to point to Vercel
* Verify SSL is working

\---

# Step 2: Authentication

**Estimated time: 2–3 days**

## 2.1 Set Up Better Auth

Install Better Auth:

Configure Better Auth with the TanStack Start plugin in `src/lib/auth.ts`:

Create the Better Auth client in `src/lib/auth.client.ts`:

Mount the auth handler as a server route:

Create auth-related database tables (users, sessions, accounts) via Drizzle migration.

## 2.2 Build Auth Pages

All auth pages live under the `\_auth` pathless layout route:

* **Sign Up page** (`src/routes/\_auth/signup.tsx`) — form with full name, display name, email, password. Email verification trigger on submit.
* **Sign In page** (`src/routes/\_auth/login.tsx`) — email/password form + Google and Apple social login buttons.
* **Forgot Password page** (`src/routes/\_auth/forgot-password.tsx`) — email input, triggers password reset email.
* **Reset Password page** (`src/routes/\_auth/reset-password.tsx`) — token-based, new password form.
* **Email Verification page** (`src/routes/\_auth/verify-email.tsx`) — token-based confirmation.

## 2.3 Set Up AWS SES

* Create AWS account (if not done)
* Verify domain in SES
* Set up SPF, DKIM, DMARC DNS records in Cloudflare
* Create SES email sending utility in `src/lib/email.ts`
* Create email templates for: verification, password reset, welcome
* Test email sending in sandbox mode
* Request production access

## 2.4 Auth Protection via Pathless Layout Routes

TanStack Start uses `beforeLoad` on pathless layout routes for access control.

**Authenticated routes** — `src/routes/\_protected.tsx`:

**Admin routes** — `src/routes/\_admin.tsx`:

The `getSession` server function:

\---

# Step 3: Database Schema — Full Migration

**Estimated time: 2–3 days**

## 3.1 Create All Schema Files

Organize Drizzle schema into files by domain:

* `src/lib/db/schema/users.ts` — users, sessions, accounts, tokens
* `src/lib/db/schema/notes.ts` — notes, recipients, tags, deliveries, reactions, responses, pinned
* `src/lib/db/schema/group-notes.ts` — group\_notes, contributors
* `src/lib/db/schema/profiles.ts` — user\_profile\_settings, wins, win\_tags, win\_reactions
* `src/lib/db/schema/gift-cards.ts` — providers, countries, products, transactions
* `src/lib/db/schema/shop.ts` — categories, vendors, products, variants, images, inventory
* `src/lib/db/schema/orders.ts` — carts, cart\_items, orders, order\_items, payments
* `src/lib/db/schema/shipping.ts` — zones, countries, rates
* `src/lib/db/schema/discounts.ts` — codes, usage
* `src/lib/db/schema/delivery.ts` — partners, physical\_delivery\_orders, status\_history
* `src/lib/db/schema/assets.ts` — design\_assets, fonts, templates
* `src/lib/db/schema/notifications.ts` — notifications, preferences
* `src/lib/db/schema/moderation.ts` — flags, filter\_results
* `src/lib/db/schema/admin.ts` — action\_logs, internal\_notes, email\_templates, social\_connections, settings, flags
* `src/lib/db/schema/analytics.ts` — search\_logs, events
* `src/lib/db/schema/workspaces.ts` — workspaces, members, invitations, budget\_usage (v2, create tables but don't build features)

## 3.2 Run Migrations

* Generate migration files: `npx drizzle-kit generate`
* Apply migrations to Neon: `npx drizzle-kit push`
* Verify all tables created correctly via Neon dashboard
* Seed platform\_settings with defaults
* Seed feature\_flags with defaults

## 3.3 Create Database Utility Layer

* Create reusable query functions in `src/server/` organized by domain using `createServerFn`
* Set up connection pooling configuration for Neon

\---

# Step 4: Admin Panel — Foundation and Content Management

**Estimated time: 4–5 days**

Build the admin panel early because it creates the data that the consumer app depends on (backgrounds, fonts, textures, templates, products, gift card configuration).

## 4.1 Admin Layout and Navigation

* Create admin layout component in `src/routes/\_admin.tsx` with sidebar navigation
* Dashboard overview page (`src/routes/\_admin/index.tsx`) with placeholder metrics
* All admin routes are protected by the `\_admin` pathless layout's `beforeLoad` (see Step 2.4)

## 4.2 Design Asset Management (Backgrounds, Textures)

* **List view** with thumbnails, type filter, drag-to-reorder
* **Upload form** — asset type selection, name, file upload to R2, color picker for solid colors
* **Edit/toggle active** and **delete** actions
* Server functions in `src/server/admin/assets.ts`: `getAssets`, `createAsset`, `updateAsset`, `deleteAsset`

## 4.3 Font Management

* **List view** with font preview
* **Add form** — font name, file upload (or Google Font name), preview text
* **Edit/toggle** and **delete**
* Server functions in `src/server/admin/assets.ts`: `getFonts`, `createFont`, `updateFont`, `deleteFont`

## 4.4 Template Management

* **List view** filtered by occasion
* **Create/edit form** — name, occasion, message starter, customization config (pick background, texture, font), thumbnail generation
* Server functions in `src/server/admin/assets.ts`: `getTemplates`, `createTemplate`, `updateTemplate`, `deleteTemplate`

## 4.5 Platform Settings and Feature Flags

* **Settings page** — key-value editor for platform settings
* **Feature flags page** — toggle switches for each feature
* Server functions: `getSettings`, `updateSetting`, `getFeatureFlags`, `updateFeatureFlag`

## 4.6 Upload Initial Content

* Upload 8–12 background colors, 6–8 patterns, 4–6 illustrations
* Upload 4–6 paper textures
* Upload 8–12 fonts
* Create 16–30 note templates across occasions

\---

# Steps 5–24: Core Features, Delivery, Admin, and Launch

Steps 5 through 24 cover the note creator, gift card integration, JoyNotes shop, cart and checkout, note delivery, group notes, reactions, dashboard, public wall, profiles, Wins, scheduled sending, notifications, remaining admin features, moderation, sharing, user settings, testing, seed data, and launch.

**Key patterns used throughout all remaining steps:**

* **Server functions** (`createServerFn` in `src/server/`) for all backend logic — type-safe, no manual fetch wiring
* **Server routes** (`src/routes/api/`) only for webhooks (Paystack, Stripe) and image generation (Satori)
* **Route loaders** with TanStack Query's `ensureQueryData` for SSR on public pages (wall, note view, profiles)
* **`head` function** on public routes for OG meta tags and SEO
* **`beforeLoad`** on pathless layouts for auth gating (already set up in Step 2)
* **TanStack Query** (`useQuery`, `useInfiniteQuery`, `useMutation`) for all client-side data fetching with optimistic updates
* **Nitro scheduled tasks** in `tasks/` directory for cron jobs (note publishing, catalog sync)
* **Zod schemas** in `src/schemas/` shared between server function validators and frontend forms
* 

**Server function example pattern (used for every feature):**



Install Satori and Sharp: `npm install satori sharp`

**SSR + SEO pattern for public pages:**



\---

# Time Estimate Summary

|Step|Description|Days|
|-|-|-|
|1|Project setup and infrastructure|1–2|
|2|Authentication|2–3|
|3|Database schema and migrations|2–3|
|4|Admin panel — content management|4–5|
|5|Note creator — core experience|5–7|
|6|Gift card integration|3–4|
|7|JoyNotes shop|5–7|
|8|Unified cart and checkout|3–4|
|9|Note delivery|2–3|
|10|Group notes|3–4|
|11|Reactions, responses, claims|2|
|12|User dashboard|3–4|
|13|Public wall of gratitude|2–3|
|14|Public profiles|2–3|
|15|Wins|1–2|
|16|Scheduled sending|1–2|
|17|Notifications|2|
|18|Admin panel — remaining features|5–7|
|19|Content moderation and safety|1–2|
|20|Sharing and download|1–2|
|21|User settings|1|
|22|Testing and polish|3–5|
|23|Seed data and pre-launch|1–2|
|24|Launch|1|
|**Total**||**56–80 days**|

This translates to roughly **8–12 weeks** for a solo developer working full-time. With a two-person team, estimate **5–7 weeks**.

\---

# Parallel Tracks

While development is happening, these must progress in parallel (from the Pre-Launch Checklist):

* **Week 1:** Domain registration, business entity registration, payment provider applications, gift card provider onboarding, AWS SES setup
* **Week 2–3:** Brand and design work, legal document drafting, social media account setup
* **Week 4–6:** Physical delivery partner negotiations, shop product sourcing, beta tester recruitment
* **Week 6–8:** Content seeding, beta testing, launch preparation

