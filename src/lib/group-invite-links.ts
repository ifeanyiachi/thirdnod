/**
 * Links that bring an invited person back to their own seat. Every link carries
 * their row id (`?c=`) so opening it marks them "opened" and their card fills
 * that row instead of adding a second one.
 */

export function contributorInviteUrl(appUrl: string, inviteCode: string, contributorId: string): string {
  return `${appUrl}/group/${inviteCode}?c=${contributorId}`
}

/** A wa.me link with the message prefilled, or null when the number has no digits. */
export function whatsappReminderUrl(phone: string | null | undefined, message: string): string | null {
  const digits = (phone ?? '').replace(/[^\d]/g, '')
  if (!digits) return null
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`
}

/**
 * The message an organizer shares with everyone at once (WhatsApp, copy). Names
 * the recipient and quotes the organizer's line for the card when there is one.
 */
export function groupShareMessage({
  recipientName,
  line,
  inviteUrl,
}: {
  recipientName: string | null | undefined
  line?: string | null
  inviteUrl: string
}): string {
  const name = recipientName?.trim() || 'someone special'
  const quoted = line?.trim() ? ` "${line.trim()}"` : ''
  return `We're signing a group card for ${name}.${quoted} Add your message here, no account needed: ${inviteUrl}`
}

/** A wa.me link with no number: WhatsApp asks who to send the prefilled message to. */
export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}
