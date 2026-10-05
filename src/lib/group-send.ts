/**
 * Rules for sending a group card (Phase 5, B8 + B2). Pure, so the server and
 * the Send sheet agree and the rules are tested without a database.
 */

export type SendWhen = 'now' | 'scheduled'
/** How the card reaches the recipient. */
export type SendDelivery = 'email' | 'whatsapp' | 'link'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_LEAD_MS = 60_000
const MAX_AHEAD_MS = 90 * 24 * 60 * 60 * 1000

export function hasPhoneDigits(phone: string | null | undefined): boolean {
  return (phone ?? '').replace(/[^\d]/g, '').length >= 7
}

/**
 * Why a send can't go ahead, or null when it can. A card always needs a way to
 * reach the recipient, unless the organizer says they'll share the link
 * themselves (decision 5). Only email can be delivered later without the
 * organizer, so scheduling needs an email address.
 */
export function sendProblem({
  when,
  delivery,
  email,
  phone,
  scheduledAt,
  now = new Date(),
}: {
  when: SendWhen
  delivery: SendDelivery
  email: string | null | undefined
  phone: string | null | undefined
  scheduledAt?: Date | string | null
  now?: Date
}): string | null {
  if (delivery === 'email' && !EMAIL_RE.test((email ?? '').trim())) return 'Add an email address to send it by email.'
  if (delivery === 'whatsapp' && !hasPhoneDigits(phone)) return 'Add a WhatsApp number to send it on WhatsApp.'
  if (when === 'scheduled') {
    if (delivery !== 'email') return 'Scheduling needs an email address, so we can deliver it for you.'
    if (!scheduledAt) return 'Pick a time to send it.'
    const at = new Date(scheduledAt).getTime()
    if (Number.isNaN(at)) return 'Pick a time to send it.'
    if (at < now.getTime() + MIN_LEAD_MS) return 'Pick a time in the future.'
    if (at > now.getTime() + MAX_AHEAD_MS) return 'Pick a time within the next 90 days.'
  }
  return null
}

/**
 * The suggested send time: 9:00 in the viewer's own timezone on the deadline's
 * date, or the next 9:00 when there's no deadline or that moment has passed
 * (decision 4). Runs in the browser, so local time is the organizer's.
 */
export function defaultSendTime(deadline: Date | string | null | undefined, now: Date = new Date()): Date {
  if (deadline) {
    const d = new Date(deadline)
    // Deadlines are saved as a calendar date at UTC midnight; read that date.
    const atNine = new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 9, 0, 0, 0)
    if (atNine.getTime() > now.getTime() + MIN_LEAD_MS) return atNine
  }
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9, 0, 0, 0)
  if (next.getTime() <= now.getTime() + MIN_LEAD_MS) next.setDate(next.getDate() + 1)
  return next
}

/** "Fri 9:00" style label in the viewer's timezone. */
export function sendTimeLabel(at: Date | string): string {
  const d = new Date(at)
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  return `${day}, ${time}`
}
