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
