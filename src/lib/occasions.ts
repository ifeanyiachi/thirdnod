/**
 * Occasions for the group nod "Gathering" journey.
 *
 * Single source of truth for the seven selectable occasions: their keys,
 * labels, emoji, and auto-generated titles. Each key maps to a warm palette
 * defined in src/styles.css via the `.gathering-surface[data-occasion="…"]`
 * selectors. Keep the two in sync.
 */

export type OccasionKey =
  | 'birthday'
  | 'farewell'
  | 'thank_you'
  | 'work_anniversary'
  | 'congratulations'
  | 'just_because'
  | 'custom'

export interface Occasion {
  key: OccasionKey
  label: string
  emoji: string
  /** Suggested title for a given recipient name. Empty string = organizer writes their own. */
  title: (name: string) => string
}

// Order is display order in the create picker: Congratulations leads and
// Custom rounds out the set (the featured chips), with the rest between.
export const OCCASIONS: readonly Occasion[] = [
  { key: 'congratulations', label: 'Congratulations', emoji: '✨', title: (name) => `Congratulations, ${name}!` },
  { key: 'farewell', label: 'Farewell', emoji: '✈️', title: (name) => `Farewell, ${name}` },
  { key: 'thank_you', label: 'Thank You', emoji: '🙏', title: (name) => `Thank you, ${name}` },
  { key: 'birthday', label: 'Birthday', emoji: '🎂', title: (name) => `Happy Birthday, ${name}!` },
  { key: 'work_anniversary', label: 'Work Anniversary', emoji: '🏆', title: (name) => `Congratulations, ${name}!` },
  { key: 'just_because', label: 'Just Because', emoji: '💝', title: () => '' },
  { key: 'custom', label: 'Custom', emoji: '✍️', title: () => '' },
] as const

const OCCASION_KEYS = new Set<string>(OCCASIONS.map((o) => o.key))

export function isOccasionKey(value: string | null | undefined): value is OccasionKey {
  return value != null && OCCASION_KEYS.has(value)
}

/** Resolve a stored/unknown value to a valid occasion key, falling back to null. */
export function resolveOccasionKey(value: string | null | undefined): OccasionKey | null {
  return isOccasionKey(value) ? value : null
}

export function getOccasion(key: string | null | undefined): Occasion | null {
  const resolved = resolveOccasionKey(key)
  return resolved ? (OCCASIONS.find((o) => o.key === resolved) ?? null) : null
}
