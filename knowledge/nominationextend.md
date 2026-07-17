# Nomination Feedback Sharing — Implementation Plan

> **Goal**: Let admins share positive nomination feedback with non-winners so every nominee feels valued. Prevent the "I nominated someone and nothing happened" feeling.

---

## Current State

| What exists | Detail |
|---|---|
| Nomination `reason` field | Free-text, written by nominator, stored on `award_nominations` |
| Nominee visibility | Nominees can see their nominations via "My Nominations" tab — but must navigate there themselves |
| Points for nominees | `pointsForNominees` on program config, awarded during `announceWinner` as `award_nominee` transaction |
| Winner notification | `award_winner` type — dedicated notification to winner |
| Broadcast notification | `award_winner_announced` — generic blast to all members including non-winners |
| Nomination statuses | `pending`, `shortlisted`, `winner`, `rejected` |
| Notification types (award) | `nominations_open`, `nomination_received`, `voting_open`, `vote_reminder`, `award_winner`, `award_winner_announced`, `judge_assigned` |

## Gaps

1. **No feedback delivery** — No admin action to proactively send nomination reasons to non-winners
2. **No attribution control** — No option for anonymous vs. attributed feedback sharing
3. **No email template** — Email dispatch has no nomination feedback template
4. **No tracking** — No status or flag to know whether feedback was shared with a nominee
5. **No bulk action** — No "share all feedback" after cycle completion
6. **Status inconsistency** — `open_vote` non-winners stay `pending` forever; `judge_panel` sets them to `rejected`

---

## Phase 1 — Schema & Enum Extensions

**Files touched:**
- `src/lib/db/schema/enums.ts`
- `src/lib/db/schema/awards.ts`

**Changes:**

1. Add `nomination_feedback_shared` to `notificationTypeEnum`
2. Add `feedbackShared` boolean column to `award_nominations` table (default `false`)
3. Add `feedbackSharedAt` timestamp column to `award_nominations` table (nullable)
4. Add `feedbackSharedBy` uuid column to `award_nominations` table (nullable, references `workspaceMembers.id`)
5. Add `feedbackAttributionMode` varchar column to `award_nominations` table — values: `attributed` | `anonymous` | null (null = not shared)
6. Add `feedbackShareMode` column to `award_programs` table — values: `manual` | `auto_on_announce` | `disabled` (default `manual`)
7. Add `feedbackDefaultAttribution` column to `award_programs` table — values: `attributed` | `anonymous` (default `attributed`)

**Success criteria:**
- `pnpm db:generate` produces a clean migration
- `pnpm db:push` applies without error
- `pnpm typecheck` passes

---

## Phase 2 — Server Functions

**Files touched:**
- `src/lib/workspace-awards.functions.ts`

**New server functions:**

### `shareNominationFeedback` (admin-only, single nomination)
- Input: `{ slug, nominationId, attributionMode: 'attributed' | 'anonymous' }`
- Validates: cycle is `completed`, nomination status is not `winner`, caller is admin
- Updates nomination: `feedbackShared = true`, `feedbackSharedAt = now`, `feedbackSharedBy = callerMemberId`, `feedbackAttributionMode = attributionMode`
- Creates in-app notification to nominee (type `nomination_feedback_shared`):
  - Attributed: "Sarah nominated you for Employee of the Month: 'Your leadership on the Q3 migration was outstanding...'"
  - Anonymous: "Someone nominated you for Employee of the Month: 'Your leadership on the Q3 migration was outstanding...'"
- Returns the updated nomination

### `shareCycleFeedback` (admin-only, bulk — all non-winner nominees in a cycle)
- Input: `{ slug, cycleId, attributionMode: 'attributed' | 'anonymous' }`
- Validates: cycle is `completed`, caller is admin
- Finds all nominations where `feedbackShared = false` AND `status != 'winner'`
- Groups by nominee (a nominee may have multiple nominations from different people)
- For each nominee: creates ONE notification aggregating all nomination reasons
  - Example: "You received 3 nominations for Employee of the Month! Here's what people said about you: ..."
- Marks all processed nominations as `feedbackShared = true`
- Returns count of nominees notified and nominations processed

### `getUnsharednominations` (admin-only)
- Input: `{ slug, cycleId }`
- Returns all nominations in a completed cycle where `feedbackShared = false` and `status != 'winner'`
- Includes nominator name, nominee name, reason text
- Used by admin UI to preview before sharing

**Modification to existing `announceWinner`:**
- After awarding points to nominees, check program's `feedbackShareMode`
- If `auto_on_announce`: call `shareCycleFeedback` internally with `feedbackDefaultAttribution`
- If `manual` or `disabled`: no change to current behavior

**Success criteria:**
- All three new functions work via manual testing
- `announceWinner` auto-share path works when `feedbackShareMode = 'auto_on_announce'`
- `pnpm typecheck` passes
- Notifications appear in recipient's notification list

---

## Phase 3 — Admin UI

**Files touched:**
- `src/routes/_protected/workspace.$slug/awards.$programId.tsx`
- New component: `src/components/workspace/awards/share-feedback-dialog.tsx`

**Changes to program detail page (`awards.$programId.tsx`):**

1. **"Share Feedback" button** — Visible to admins on completed cycles, next to "Announce Winner"
   - Badge showing count of unshared nominations
   - Opens `ShareFeedbackDialog`

2. **ShareFeedbackDialog component:**
   - Lists all unshared nominations grouped by nominee
   - Each nomination shows: nominee name/avatar, nominator name, reason text (truncated with expand)
   - Global toggle: `Attributed` / `Anonymous` (defaults to program's `feedbackDefaultAttribution`)
   - Per-nomination override: admin can toggle individual nominations to attributed/anonymous
   - Per-nomination exclude: admin can uncheck nominations they don't want to share
   - "Preview" mode: shows exactly what each nominee will receive
   - "Share Selected" button → calls `shareCycleFeedback` or individual `shareNominationFeedback`
   - Confirmation dialog: "Share feedback with X nominees? This cannot be undone."

3. **Shared indicator** on nomination rows — small check/mail icon if `feedbackShared = true`, with tooltip showing when and by whom

**Changes to program settings (create/edit program dialog):**

4. Add "Feedback Sharing" section:
   - `feedbackShareMode` select: Manual / Auto on Winner Announcement / Disabled
   - `feedbackDefaultAttribution` toggle: Attributed / Anonymous
   - Help text explaining each mode

**Success criteria:**
- Admin can see unshared nomination count on completed cycles
- Dialog shows correct nominations with preview
- Share action sends notifications and updates UI state
- Program settings correctly save feedback sharing preferences
- Shared/unshared status visually distinguishable

---

## Phase 4 — Email Delivery & Notification Preferences

**Files touched:**
- `src/lib/services/email-dispatch.ts` (or new template file)
- `src/lib/notification.functions.ts`
- Settings UI (notification preferences section)

**Changes:**

1. **Email template for `nomination_feedback_shared`:**
   - Subject: "You were nominated for [Program Name]!"
   - Body: warm, celebratory tone with the nomination reason(s)
   - Attributed: includes nominator name
   - Anonymous: "A colleague" instead of name
   - CTA button: "View Your Nominations" → links to awards page "My Nominations" tab
   - Footer: standard workspace branding

2. **Notification preference support:**
   - Add `nomination_feedback_shared` to the notification preferences UI
   - Default: in-app ON, email ON
   - Respect user preferences when sending

3. **Wire email dispatch:**
   - When `createNotification` is called with type `nomination_feedback_shared`, also dispatch email if user has `emailEnabled` for this type

**Success criteria:**
- Email sent when feedback is shared (if user has email enabled)
- Email renders correctly with attributed and anonymous modes
- User can disable this notification type in preferences
- `pnpm typecheck` passes

---

## Phase 5 — Polish & Edge Cases

**Files touched:** Various

**Changes:**

1. **Fix status inconsistency**: When `closeCycle` runs in `open_vote` mode, set non-winner nominations to `rejected` (matching `judge_panel` behavior)

2. **My Nominations enhancement**: On the nominee's "My Nominations > Received" tab, show a visual indicator when feedback has been shared — e.g., "Your nominator's feedback was shared with you" badge, distinguishing nominations where the admin explicitly surfaced the feedback vs. ones the nominee found on their own

3. **Cron integration**: If `feedbackShareMode = 'auto_on_announce'` and the cron auto-closes a cycle and auto-announces, feedback sharing should also trigger automatically

4. **Audit trail**: Log feedback sharing actions in workspace activity (who shared, when, how many nominations, attribution mode)

5. **Rate limiting**: Prevent accidental double-sharing — `shareNominationFeedback` should no-op if already shared (return success with a flag indicating it was already shared)

**Success criteria:**
- No duplicate notifications on re-share attempts
- Cron-driven auto-announce triggers auto-share when configured
- Status consistency across both selection modes
- Audit entries visible to admins

---

## Project Manager

| Item | Detail |
|---|---|
| **Owner** | Admin — this is an admin-driven feature |
| **Priority** | High — directly addresses nominee engagement gap |
| **Estimated effort** | ~3-4 sessions across 5 phases |
| **Dependencies** | None — builds on existing award system, no external integrations |
| **Risk** | Low — additive feature, no breaking changes to existing flows |

### Phase Dependencies

```
Phase 1 (Schema) ──► Phase 2 (Server Functions) ──► Phase 3 (Admin UI)
                                                  ──► Phase 4 (Email)
                                                  ──► Phase 5 (Polish)
```

Phases 3, 4, and 5 can run in parallel after Phase 2 is complete.

### Milestones

| Phase | Description | Deliverable | Checkpoint |
|---|---|---|---|
| 1 | Schema & Enum Extensions | Migration file, updated types | DB push succeeds, typecheck passes |
| 2 | Server Functions | 3 new functions + announceWinner modification | Manual test of share flow, notifications appear |
| 3 | Admin UI | Share dialog, program settings, status indicators | Admin can preview and share feedback from UI |
| 4 | Email Delivery | Email template, notification preferences | Email received with correct content and attribution |
| 5 | Polish & Edge Cases | Status fix, cron integration, audit trail | Full end-to-end flow verified, no duplicates |

### Out of Scope (for now)

- **Nominee self-service opt-in/out** for receiving feedback (covered by notification preferences)
- **Presentation slides export** (Nectar feature — could be Phase 6 if desired)
- **Peer-to-peer feedback sharing** (only admin-initiated for now)
- **Custom admin message** appended to nomination reasons (could be Phase 6)
- **Feedback reaction** — nominee reacting to or thanking their nominator (could be Phase 6)

### Rollback Plan

All changes are additive:
- New columns have defaults / are nullable — no migration risk
- New notification type added to enum — backwards compatible
- New server functions don't modify existing ones (except `announceWinner` auto-share path, which is gated by `feedbackShareMode` defaulting to `manual`)
- UI changes are behind admin role checks
