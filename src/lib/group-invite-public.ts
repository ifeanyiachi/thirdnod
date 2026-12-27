/**
 * What the public invite page may show about who's at the table. Anyone with
 * the link can load it, so it carries first names of people who have signed
 * (never anonymous ones) and nothing about people who were only invited.
 */

export type RosterRow = {
  contributorName: string
  photoUrl: string | null
  nodId: string | null
  userId: string | null
  isAnonymous: boolean
}

export type PublicSeat = {
  id: string
  name: string
  photoUrl: string | null
  filled: boolean
  isOrganizer: boolean
}

export const SAVED_SEAT_LABEL = 'Saved seat'
export const ANONYMOUS_LABEL = 'Someone'
/** Whose card it is, for a signer who asked not to be named. Only the organizer sees the real name. */
export const ANONYMOUS_SIGNER = 'Anonymous'

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? ''
}

export function toPublicSeats(rows: RosterRow[], organizerId: string): PublicSeat[] {
  return rows.map((row, i) => {
    const isOrganizer = row.userId != null && row.userId === organizerId
    const filled = row.nodId !== null
    if (!filled) {
      // The organizer is already named on the page ("Tunde saved you a seat").
      const name = isOrganizer ? firstName(row.contributorName) : SAVED_SEAT_LABEL
      return { id: String(i), name, photoUrl: null, filled, isOrganizer }
    }
    if (row.isAnonymous) {
      return { id: String(i), name: ANONYMOUS_LABEL, photoUrl: null, filled, isOrganizer: false }
    }
    return { id: String(i), name: firstName(row.contributorName), photoUrl: row.photoUrl, filled, isOrganizer }
  })
}

/** First names of people who signed openly, for "Tunde, Chioma and 3 others". */
export function publicSignerNames(rows: RosterRow[], limit = 3): string[] {
  return rows
    .filter((r) => r.nodId !== null && !r.isAnonymous)
    .slice(0, limit)
    .map((r) => firstName(r.contributorName))
}

/** "Tunde signed", "Tunde and Chioma signed", "Tunde, Chioma and 3 others signed". */
export function signedLine(names: string[], signedCount: number): string | null {
  if (signedCount <= 0) return null
  if (names.length === 0) return `${signedCount} ${signedCount === 1 ? 'person has' : 'people have'} signed`
  const others = signedCount - names.length
  if (others <= 0) {
    return names.length === 1 ? `${names[0]} signed` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} signed`
  }
  return `${names.join(', ')} and ${others} other${others === 1 ? '' : 's'} signed`
}
