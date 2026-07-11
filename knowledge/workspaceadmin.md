# Workspace Admin Onboarding — "Open a Workspace" Flow

## Context

Today, a workspace admin must: sign up for a personal account → verify email → land in `/notes` → navigate to create a workspace separately. This creates friction for B2B admins arriving from the marketing page who want to set up a workspace for their team.

This plan adds a combined signup + workspace creation flow via a marketing page CTA → `/open-workspace`. One multi-step form handles account creation and workspace setup in a single journey.

---

## Prerequisites

The Phase 1 redirect chain fix from `workspaceadd.md` is **already implemented**:
- `signup.tsx` threads `redirect` → `callbackURL` through to `verify-email`
- `auth.ts` extracts `callbackURL` from the verification URL and embeds it in the email link
- `verify-email.tsx` redirects to `callbackURL` after verification

No additional prerequisite work needed.

---

## Design Decisions

1. **Workspace data through verification:** Encode workspace name/description as search params in the `callbackURL` (e.g., `/open-workspace?workspaceName=Acme+Corp&step=create`). No new DB tables, no sessionStorage (which breaks cross-browser email opens). The redirect chain already handles URL encoding.

2. **Step order — workspace details first, then account:** Collecting workspace info *before* signup means the `callbackURL` contains the workspace data when `signUp.email()` is called. If collected after, the verification email would already have been sent without workspace context.

3. **Single top-level route:** `/open-workspace` is not under `_auth/` (must work for logged-in users) or `_protected/` (must work for unauthenticated users). Same pattern as `claim-account.tsx`.

4. **No new server functions needed.** The existing `createWorkspace` in `workspace.functions.ts` does exactly what's required.

5. **Auth methods:** Both email/password and Google OAuth supported. Google OAuth skips email verification entirely.

6. **No team invite step in onboarding.** Admin lands in the workspace dashboard and can invite teammates from the members page.

---

## User Flows

### Flow A: Unauthenticated — Email/Password

```
/open-workspace (no session)
  → Step 1: Workspace name + optional description
  → Step 2: Name, email, password (+ Google OAuth button)
    signUp.email({ callbackURL: '/open-workspace?workspaceName=...&step=create' })
  → Step 3: "Check your email" screen
  → User clicks verification link
  → Auto-sign-in → redirect to /open-workspace?workspaceName=...&step=create
  → Auto-create workspace → redirect to /workspace/{slug}/dashboard
```

### Flow B: Unauthenticated — Google OAuth

```
/open-workspace (no session)
  → Step 1: Workspace name
  → Step 2: Click "Continue with Google"
    signIn.social({ callbackURL: '/open-workspace?workspaceName=...&step=create' })
  → Google OAuth → redirect back
  → Auto-create workspace → redirect to dashboard
```

### Flow C: Already Logged In

```
/open-workspace (session exists, no step param)
  → Show workspace name form only
  → Submit → createWorkspace() → redirect to /workspace/{slug}/dashboard
```

---

## Phase 1 — Create the `/open-workspace` Route

**Status:** Done

**New file:** `src/routes/open-workspace.tsx`

Single route with client-side step management. ~250-300 lines.

### 1.1 Search Params

Define `validateSearch` to parse:
- `workspaceName?: string`
- `workspaceDescription?: string`
- `step?: 'workspace' | 'account' | 'verify' | 'create'`

### 1.2 Route `beforeLoad`

Call `getSession()` and return `{ session }` (nullable) to the component.

### 1.3 Component Step Machine

Step determination logic:
- If `session` exists + `step=create` + `workspaceName` → auto-create workspace (loading screen)
- If `session` exists (no `step=create`) → show workspace form only
- If no session → show step 1 (workspace) → step 2 (account) → step 3 (verify)

### 1.4 Step Components

**WorkspaceStep:**
- Company name input (required)
- Description textarea (optional)
- Reuse shadcn `Input`, `Textarea`, `Button`

**AccountStep:**
- Name, email, password, confirm password fields
- Google OAuth button
- Same validation as `signup.tsx`: min 8 chars, uppercase, lowercase, number
- On email/password submit: `signUp.email({ callbackURL: '/open-workspace?workspaceName={encoded}&workspaceDescription={encoded}&step=create' })`
- On Google OAuth: `signIn.social({ provider: 'google', callbackURL: '/open-workspace?workspaceName={encoded}&step=create' })`

**VerifyStep:**
- "Check your email" screen adapted from `verify-email.tsx` `CheckYourEmailView`
- Resend button with correct `callbackURL` containing workspace data

**CreatingStep:**
- Loading spinner + "Setting up your workspace..."
- `useEffect` calls `createWorkspace({ name: workspaceName, description: workspaceDescription })`
- On success: `navigate({ to: '/workspace/$slug/dashboard', params: { slug } })`
- On failure: show workspace form pre-filled with error message

### Patterns to Reuse

| Pattern | Source |
|---|---|
| Form validation, password rules | `src/routes/_auth/signup.tsx` |
| `signUp.email()`, `signIn.social()` | `src/lib/auth-client.ts` |
| `createWorkspace()` | `src/lib/workspace.functions.ts` |
| Check-your-email UI | `src/routes/_auth/verify-email.tsx` |
| shadcn UI components | `src/components/ui/` (Button, Input, Card) |

---

## Phase 2 — Marketing Page CTA

**Status:** Done

**Modified file:** `src/routes/index.tsx`

Add an "Open a Workspace" CTA button/link pointing to `/open-workspace`. Small addition alongside existing marketing page content (~3 lines).

---

## Edge Cases

| Scenario | Handling |
|---|---|
| Refresh during account step | Workspace data in component state is lost; user re-enters (form is short) |
| Direct nav to `?step=create` without `workspaceName` | Fall back to workspace form instead of auto-creating |
| Verification email opened in different browser | Works — workspace data is in the URL, not sessionStorage |
| Double-click create | Loading flag prevents duplicate `createWorkspace` calls |
| Workspace creation fails | Show workspace form pre-filled with error message for retry |
| User already has workspaces | No restriction — `createWorkspace` allows multiple |
| Slug collision | `generateSlug` appends random suffix, effectively impossible |

---

## Files Summary

- **New:** `src/routes/open-workspace.tsx`
- **Modified:** `src/routes/index.tsx` (add CTA link)
- **Referenced (no changes):** `src/lib/workspace.functions.ts`, `src/routes/_auth/signup.tsx`, `src/routes/_auth/verify-email.tsx`, `src/lib/auth-client.ts`

---

## Verification

1. **Email/password path:** `/open-workspace` in incognito → workspace name → signup → verify email → confirm auto-redirect → workspace created → dashboard
2. **Google OAuth path:** `/open-workspace` → workspace name → Google → redirect back → workspace created → dashboard
3. **Logged-in path:** Log in → `/open-workspace` → workspace name → submit → workspace created → dashboard
4. **Edge case:** `/open-workspace?step=create` without `workspaceName` → shows workspace form, not crash
5. Run `pnpm typecheck` and `pnpm lint`
