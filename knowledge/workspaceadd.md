# B2B Direct Onboarding — Phased Implementation Plan

## Context

Today, every B2B user must independently sign up for a personal account, verify their email, then manually navigate back to an invitation link to join a workspace. The redirect context is lost through signup (hardcoded to `/notes`), and there's no way for workspace admins to create accounts on behalf of employees. This plan adds two complementary features so B2B users can onboard directly into a workspace without the personal-account-first friction.

---

## Phase 1 — Fix Redirect Chain (Feature 1 prereqs)

**Status:** Pending

**Goal:** Thread a `redirect` query parameter through login → signup → verify-email so workspace context is preserved through the auth flow.

### 1.1 `src/routes/_auth/login.tsx`
- Add `validateSearch` to parse `redirect` param (string, must start with `/`, not `//`, defaults to `'/notes'`)
- Use it in `onSuccess` (`navigate({ to: redirect })`) and in `handleGoogleSignIn` (`callbackURL: redirect`)
- Forward `redirect` in the "Sign up" footer link

### 1.2 `src/routes/_auth/signup.tsx`
- Same `validateSearch` for `redirect`
- In `onSuccess`, navigate to `/verify-email` with `callbackURL: redirect` (not hardcoded `'/notes'`)
- In `handleGoogleSignIn`, pass `callbackURL: redirect`
- Forward `redirect` in the "Sign in" footer link

### 1.3 `src/lib/auth.ts`
- The `sendVerificationEmail` callback hardcodes `callbackURL=/notes` in the verification URL (line 26)
- Change to accept and forward the `callbackURL` from the client request
- better-auth passes a `url` parameter to this callback that includes the client-specified `callbackURL` — use it instead of constructing our own URL

### 1.4 `src/routes/_auth/verify-email.tsx`
- The `ResendVerificationForm` component hardcodes `callbackURL: '/notes'` (line 163)
- Pass `callbackURL` from the parent as a prop and use it

---

## Phase 2 — Invitation-Aware Signup (Feature 1)

**Status:** Pending

**Goal:** Add signup links to invite/join pages so unauthenticated users can create accounts without losing workspace context.

### 2.1 `src/routes/workspace-invite.$token.tsx`
- In the unauthenticated block (lines 73-88), add a "Don't have an account? Sign up" link below the existing "Sign in" button
- Both links include `redirect=/workspace-invite/{token}`

### 2.2 `src/routes/workspace-join.$token.tsx`
- Same pattern: add signup link with `redirect=/workspace-join/{token}`

### Data flow
```
Invite link (no session) → Sign up link → /signup?redirect=/workspace-invite/{token}
→ signup → /verify-email?callbackURL=/workspace-invite/{token}
→ email link → verify → auto-sign-in → redirect to /workspace-invite/{token}
→ user sees Accept button → joins workspace
```

---

## Phase 3 — Provisioning Backend (Feature 2)

**Status:** Pending

**Goal:** Create server functions for admin-provisioned accounts and the claim account page.

### Design decisions
- **No new tables.** Claim tokens go in the existing `verifications` table (identifier: `claim-account:{email}`)
- Unclaimed members use `workspace_members.status = 'pending_claim'` (plain varchar column, no migration needed)
- **Password hashing** uses the same scrypt pattern as better-auth (N=16384, r=16, p=1, keyLen=64)
- **Claim page** is a top-level route (`/claim-account`), not under `_auth/`

### 3.1 New: `src/lib/workspace-provision.functions.ts`

Server functions:
- `provisionMember({ slug, email, name, role, department?, jobTitle? })` — Requires workspace admin. If user exists and is already a member: error. If user exists but not a member: add as active member, send notification email. If user doesn't exist: create `users` row (emailVerified=false), create `workspace_members` row (status='pending_claim'), generate claim token in `verifications`, send claim email.
- `validateClaimToken({ token })` — Look up in `verifications` where identifier starts with `claim-account:`, validate expiry. Return user/workspace info or null.
- `claimAccount({ token, password })` — Validate token, hash password, create `accounts` row (providerId='credential'), set emailVerified=true, update member status to 'active', delete verification row, sign user in, return workspace slug.
- `resendClaimEmail({ slug, memberId })` — Requires workspace admin. Regenerates claim token (30-day expiry), sends new email.

### 3.2 New: `src/routes/claim-account.tsx`

Top-level route. Reads `token` from search params. Shows workspace name, user name, and a "set your password" form. On success, redirects to workspace dashboard.

### Claim email template
Uses existing `buildEmailHtml` from `src/lib/email-templates.ts`:
- Header: "Activate your account"
- Subtitle: "Welcome to {workspaceName}!"
- Body: "{adminName} has created a Thirdnod account for you..."
- CTA: "Set up your account" → /claim-account?token={token}
- Footer: "This link expires in 30 days."

---

## Phase 4 — Provisioning UI (Feature 2)

**Status:** Pending

**Goal:** Add admin UI for provisioning accounts and managing unclaimed members.

### 4.1 `src/routes/_protected/workspace.$slug/members.tsx`
- Add "Add Account" action alongside existing "Invite" button
- Provision form: email (required), name (required), role (dropdown), department/job title (optional)
- Show provisioned-but-unclaimed members with a "Pending setup" badge
- Admin actions for unclaimed: "Resend claim email", "Remove"
- Filter client-side by `status === 'pending_claim'`

### 4.2 `src/lib/workspace-import.functions.ts` + `src/components/workspace/csv-import-modal.tsx`
- Add a `mode: 'invite' | 'provision'` toggle to bulk import
- In provision mode: create user rows + pending_claim memberships + claim tokens for new emails

---

## Phase 5 — Edge Case Hardening

**Status:** Done

**Goal:** Handle edge cases around provisioned accounts.

### 5.1 `src/lib/auth.functions.ts`
- Post-login check in `ensureSession()`: if user has any `pending_claim` memberships, flip them to `active`
- Handles: user signs up normally before claiming, or uses Google OAuth

### Edge case matrix

| Scenario | Handling |
|---|---|
| Claim token expires | Admin can resend from members page |
| User signs up normally before claiming | Post-login pending_claim → active check |
| Login attempt before claiming | No accounts row → "Invalid email or password" |
| Admin provisions an already-invited email | Cancel pending invitation, provision instead |
| Provisioned user uses Google OAuth | OAuth creates accounts row; post-login check activates membership |

---

## Verification

- **Feature 1:** Create a workspace, generate an invite. Open invite link in incognito. Click "Sign up" → complete signup → verify email → confirm redirect back to invite page → accept → land in workspace dashboard.
- **Feature 2:** As workspace admin, provision a new member. Check claim email arrives. Click claim link → set password → confirm landing in workspace. Then: try logging in with the provisioned email before claiming (should fail). Test resend. Test bulk CSV provision.
- **Both:** Run `pnpm typecheck` and `pnpm test:unit` after each phase.
