/** The link to a card for everyone who isn't its recipient. */
export function publicCardPath(group: { id: string; publicCode: string | null }): string {
  return group.publicCode ? `/c/${group.publicCode}` : `/n/group/${group.id}`
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Signing links from before people had their own code carry their row id in `?c=`. */
export function inviteSearch(search: Record<string, unknown>): { c?: string } {
  return typeof search.c === 'string' && UUID_RE.test(search.c) ? { c: search.c } : {}
}

/** The signing link everyone shares. */
export function groupInviteUrl(appUrl: string, inviteCode: string): string {
  return `${appUrl}/s/${inviteCode}`
}

/**
 * The link that brings an invited person back to their own seat: opening it marks them "opened", and
 * their card fills that row instead of adding a second one. People invited before they had their own
 * code are told apart by their row id (`?c=`).
 */
export function contributorInviteUrl(
  appUrl: string,
  groupInviteCode: string,
  person: { id: string; inviteCode: string | null },
): string {
  return person.inviteCode ? `${appUrl}/s/${person.inviteCode}` : `${appUrl}/s/${groupInviteCode}?c=${person.id}`
}

/** A wa.me link with the message prefilled, or null when the number has no digits. */
export function whatsappReminderUrl(phone: string | null | undefined, message: string): string | null {
  const digits = (phone ?? '').replace(/[^\d]/g, '')
  if (!digits) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

/**
 * The message an organizer shares with everyone at once (WhatsApp, copy). Names
 * the recipient, quotes the organizer's line when there is one, and says when to
 * sign by. Always ends with the link.
 */
export function groupShareMessage({
  recipientName,
  line,
  deadline,
  inviteUrl,
}: {
  recipientName: string | null | undefined
  line?: string | null
  deadline?: Date | string | null
  inviteUrl: string
}): string {
  const name = recipientName?.trim() || 'someone special'
  const quoted = line?.trim() ? ` “${line.trim()}”` : ''
  const by = deadline ? ` by ${formatSignBy(deadline)}` : ''
  return `We’re signing a Group Nod for ${name}.${quoted} Add your message${by}, no account needed: ${inviteUrl}`
}

/** "Friday 8 January". Sign-by dates are stored as UTC days; a scheduled send is an instant, so pass no zone. */
export function formatSignBy(deadline: Date | string, timeZone: string | undefined = 'UTC'): string {
  const date = new Date(deadline)
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { ...o, timeZone }).format(date)
  return `${part({ weekday: 'long' })} ${part({ day: 'numeric', month: 'long' })}`
}

export type Person = { name: string; contact: string }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const isEmail = (contact: string) => EMAIL_RE.test(contact.trim())

/** `inviteContributors` accepts at most this many people at once. */
export const MAX_PEOPLE = 50

/** What's wrong with a person about to be added, or null when they can be. */
export function personError(person: Person, people: Person[]): string | null {
  const contact = person.contact.trim()
  if (!person.name.trim()) return 'Add their name.'
  if (!contact) return 'Add their email or WhatsApp number.'
  // Anything that isn't an email is treated as a phone number, so catch mistyped emails here.
  if (!isEmail(contact) && !(/^[+\d\s().-]+$/.test(contact) && contact.replace(/\D/g, '').length >= 7)) {
    return 'That doesn’t look like an email or WhatsApp number.'
  }
  if (people.some((p) => p.contact.trim().toLowerCase() === contact.toLowerCase())) return 'They’re already on the list.'
  if (people.length >= MAX_PEOPLE) return `You can add ${MAX_PEOPLE} people here. Share the link with the rest.`
  return null
}

/** A wa.me link with no number: WhatsApp asks who to send the prefilled message to. */
export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}
