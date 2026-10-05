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
