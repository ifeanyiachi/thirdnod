/**
 * The organizer's dashboard checklist and the small labels around it. Pure, so
 * the "which step is next" rules are tested without rendering.
 */

export type ChecklistStepKey = 'create' | 'invite' | 'sign' | 'send'

export type ChecklistStep = {
  key: ChecklistStepKey
  done: boolean
  /** Exactly one step is next until the card is sent; none after. */
  next: boolean
}

const ORDER: ChecklistStepKey[] = ['create', 'invite', 'sign', 'send']

export function groupChecklist({
  invitedCount,
  organizerSigned,
  sent,
}: {
  /** People on the card other than the organizer. */
  invitedCount: number
  organizerSigned: boolean
  sent: boolean
}): ChecklistStep[] {
  const done: Record<ChecklistStepKey, boolean> = {
    create: true,
    invite: sent || invitedCount > 0,
    sign: sent || organizerSigned,
    send: sent,
  }
  const next = ORDER.find((key) => !done[key]) ?? null
  return ORDER.map((key) => ({ key, done: done[key], next: key === next }))
}

const DAY_MS = 24 * 60 * 60 * 1000

/** "6 days left" / "1 day left" / "Due today" / "Deadline passed", or null with no deadline. */
export function deadlineLabel(deadline: Date | string | null | undefined, now: Date = new Date()): string | null {
  if (!deadline) return null
  const days = Math.ceil((new Date(deadline).getTime() - now.getTime()) / DAY_MS)
  if (days < 0) return 'Deadline passed'
  if (days === 0) return 'Due today'
  return days === 1 ? '1 day left' : `${days} days left`
}

/** 24 → "0:24", 75 → "1:15". */
export function formatDuration(secs: number): string {
  const s = Math.max(0, Math.round(secs))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

type RosterRow = { userId: string | null; nodId: string | null; openedAt: Date | string | null }

/** Guests still to sign, split by whether they've opened their invite. */
export function waitingGuests<T extends RosterRow>(rows: T[], organizerId: string) {
  const waiting = rows.filter((r) => r.nodId === null && r.userId !== organizerId)
  return {
    waiting,
    opened: waiting.filter((r) => r.openedAt != null).length,
    invited: waiting.filter((r) => r.openedAt == null).length,
  }
}
