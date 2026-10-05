import crypto from 'node:crypto'

/**
 * Group contributors' emails are stored encrypted with a random IV, so the
 * same address never encrypts to the same value and can't be matched in SQL.
 * `contributor_email_hash` holds this deterministic keyed hash instead.
 */

export function normalizeContributorEmail(email: string): string {
  return email.trim().toLowerCase()
}

/** HMAC-SHA256 (hex) of the normalized email, or null for a blank address. */
export function hashContributorEmail(
  email: string | null | undefined,
  key: string | undefined = process.env.ENCRYPTION_KEY,
): string | null {
  if (!email) return null
  const normalized = normalizeContributorEmail(email)
  if (!normalized) return null
  if (!key) throw new Error('ENCRYPTION_KEY is required to hash contributor emails')
  return crypto.createHmac('sha256', key).update(normalized).digest('hex')
}
