/**
 * Auto-saving a nod's recipient as a contact (nodredo 5.4): find the sender's
 * existing contact for this recipient, then fill in only what it's missing.
 * Pure so the match rules can be unit-tested.
 */

export type ExistingContact = {
  id: string
  name: string
  email: string | null
  phoneNumber: string | null
  streetAddress: string | null
  state: string | null
  country: string | null
}

export type RecipientForContact = {
  name: string
  email: string | null
  phoneNumber: string | null
  /** The physical-copy address, when one was sent. */
  address: { address: string; state: string; country: string } | null
}

const normEmail = (v: string | null | undefined) => (v ?? '').trim().toLowerCase()
const normPhone = (v: string | null | undefined) => (v ?? '').replace(/\D/g, '')
const normName = (v: string | null | undefined) => (v ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
const isBlank = (v: string | null | undefined) => !v || !v.trim()

/**
 * Match order: email, then phone, then exact name (case- and space-insensitive).
 * (Contacts don't store a user id, so a picked @user, whose email we never see, matches by name.)
 */
export function findMatchingContact<T extends ExistingContact>(
  contacts: T[],
  recipient: RecipientForContact,
): T | null {
  const email = normEmail(recipient.email)
  if (email) {
    const byEmail = contacts.find((c) => normEmail(c.email) === email)
    if (byEmail) return byEmail
  }
  const phone = normPhone(recipient.phoneNumber)
  // Too short to be a real number (e.g. only a country code).
  if (phone.length >= 7) {
    const byPhone = contacts.find((c) => normPhone(c.phoneNumber) === phone)
    if (byPhone) return byPhone
  }
  const name = normName(recipient.name)
  if (name) {
    const byName = contacts.find((c) => normName(c.name) === name)
    if (byName) return byName
  }
  return null
}

/** Fields to set on an existing contact: only the empty ones, never overwriting. */
export function contactFillUpdate(
  existing: ExistingContact,
  recipient: RecipientForContact,
): Partial<Pick<ExistingContact, 'email' | 'phoneNumber' | 'streetAddress' | 'state' | 'country'>> {
  const update: Partial<Pick<ExistingContact, 'email' | 'phoneNumber' | 'streetAddress' | 'state' | 'country'>> = {}
  if (isBlank(existing.email) && !isBlank(recipient.email)) update.email = recipient.email!.trim()
  if (isBlank(existing.phoneNumber) && normPhone(recipient.phoneNumber).length >= 7) {
    update.phoneNumber = recipient.phoneNumber!.trim()
  }
  // The address is filled as a unit, only when the contact has none of it.
  const a = recipient.address
  if (
    a && !isBlank(a.address) &&
    isBlank(existing.streetAddress) && isBlank(existing.state) && isBlank(existing.country)
  ) {
    update.streetAddress = a.address.trim()
    if (!isBlank(a.state)) update.state = a.state.trim()
    if (!isBlank(a.country)) update.country = a.country.trim()
  }
  return update
}

/** Values for a new contact, or null when there's no name to save under. */
export function newContactValues(recipient: RecipientForContact) {
  const name = recipient.name.trim()
  if (!name) return null
  const a = recipient.address
  return {
    name,
    email: isBlank(recipient.email) ? null : recipient.email!.trim(),
    phoneNumber: normPhone(recipient.phoneNumber).length >= 7 ? recipient.phoneNumber!.trim() : null,
    streetAddress: a && !isBlank(a.address) ? a.address.trim() : null,
    state: a && !isBlank(a.state) ? a.state.trim() : null,
    country: a && !isBlank(a.country) ? a.country.trim() : null,
  }
}
