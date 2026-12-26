import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from './env'

/**
 * Tells a group nod's recipient apart from everyone else who can open its public page (the wall
 * and the signers' emails link there too). Their link carries this key; only with it does the page
 * show what the gifts are, take a delivery address, or send a thank-you in their name.
 */
export function recipientKey(groupId: string): string {
  return createHmac('sha256', env.BETTER_AUTH_SECRET).update(`group-recipient:${groupId}`).digest('base64url').slice(0, 24)
}

export function isRecipientKey(groupId: string, key: string | undefined): boolean {
  if (!key) return false
  const expected = Buffer.from(recipientKey(groupId))
  const given = Buffer.from(key)
  return given.length === expected.length && timingSafeEqual(given, expected)
}

/** The link to send the recipient. Never put it anywhere other people will see it. */
export function recipientLink(groupId: string): string {
  return `${env.APP_URL}/n/group/${groupId}?for=${recipientKey(groupId)}`
}
