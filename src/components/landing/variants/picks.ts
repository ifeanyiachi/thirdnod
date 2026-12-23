export const SECTION_KEYS = ['hero', 'closing'] as const
export type SectionKey = (typeof SECTION_KEYS)[number]
export type VariantPicks = Partial<Record<SectionKey, string>>

/** Reads ?hero=a&closing=c from the URL. Always empty in production. */
export function parsePicks(search: Record<string, unknown>): VariantPicks {
  const picks: VariantPicks = {}
  if (!import.meta.env.DEV) return picks
  for (const key of SECTION_KEYS) {
    const value = search[key]
    if (typeof value === 'string' && /^[a-d]$/.test(value)) picks[key] = value
  }
  return picks
}
