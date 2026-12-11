/**
 * Group card covers: the shared shapes and pure helpers used by the create
 * flow, the loaders (src/lib/services/group-cover.ts) and <GroupCover />.
 *
 * A cover is four optional choices stored on `group_nods`: a design (a
 * `design_assets` row tagged `metadata.groupCover`), an accent colour, a name
 * font and a photo. A group with none of them keeps its occasion palette.
 */

export type CoverFont = { id: string; familyName: string; fileUrl: string }

/** A cover design as offered in the picker and resolved on a group. */
export type CoverDesign = {
  id: string
  name: string
  /** CSS pattern key (see `.cover-pattern` in styles.css); null for image designs. */
  pattern: string | null
  imageUrl: string | null
  /** The design's own accent, used until the organizer picks one. */
  accent: string | null
  occasions: string[]
}

/** What every group loader returns as `cover` (null when nothing is set). */
export type GroupCoverData = {
  designId: string | null
  pattern: string | null
  imageUrl: string | null
  /** The organizer's accent, else the design's. */
  accent: string | null
  font: CoverFont | null
  photoUrl: string | null
}

/** Accent dots in the cover picker (Soft Luxe coral first). */
export const COVER_ACCENTS = ['#c2553a', '#c98a2b', '#d0607e', '#2f7f86', '#3d6b4f', '#5a4fa0', '#1e1a17'] as const

/**
 * The name styles offered besides the default (the brand face, Plus Jakarta Sans), by `fonts.name`.
 * Missing rows are simply not offered.
 */
export const COVER_FONT_NAMES = { modern: 'Montserrat', handwritten: 'Caveat' } as const

export const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/

type DesignMetadata = { groupCover?: unknown; pattern?: unknown; accent?: unknown; occasions?: unknown }

/** Reads a `design_assets` row as a cover design; null when it isn't one. */
export function toCoverDesign(row: {
  id: string
  name: string
  fileUrl: string | null
  metadata: unknown
}): CoverDesign | null {
  const meta = (row.metadata ?? {}) as DesignMetadata
  if (meta.groupCover !== true) return null
  const pattern = typeof meta.pattern === 'string' ? meta.pattern : null
  if (!pattern && !row.fileUrl) return null
  return {
    id: row.id,
    name: row.name.replace(/^Cover:\s*/, ''),
    pattern,
    imageUrl: row.fileUrl,
    accent: typeof meta.accent === 'string' && HEX_COLOR_RE.test(meta.accent) ? meta.accent : null,
    occasions: Array.isArray(meta.occasions) ? meta.occasions.filter((o): o is string => typeof o === 'string') : [],
  }
}

/** The occasion's designs first, then the rest, keeping their order within each. */
export function sortDesignsForOccasion(designs: CoverDesign[], occasion: string | null): CoverDesign[] {
  if (!occasion) return designs
  const own = designs.filter((d) => d.occasions.includes(occasion))
  return [...own, ...designs.filter((d) => !d.occasions.includes(occasion))]
}

/**
 * A design for a creator who doesn't customize: random within the occasion's
 * set (all designs when the occasion has none), so cards for the same occasion
 * can differ. `random` is injectable for tests.
 */
export function pickDefaultDesign(
  designs: CoverDesign[],
  occasion: string | null,
  random: () => number = Math.random,
): CoverDesign | null {
  const own = occasion ? designs.filter((d) => d.occasions.includes(occasion)) : []
  const pool = own.length > 0 ? own : designs
  if (pool.length === 0) return null
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))]!
}

/** The stylesheet or @font-face that loads a font row, whichever form its fileUrl takes. */
export function fontSource(font: Partial<CoverFont> & Pick<CoverFont, 'fileUrl'>): { kind: 'stylesheet' | 'face'; value: string } {
  if (font.fileUrl.startsWith('google:')) {
    const family = font.fileUrl.slice('google:'.length).replace(/[^a-zA-Z0-9+ -]/g, '')
    return { kind: 'stylesheet', value: `https://fonts.googleapis.com/css2?family=${family}:wght@400;500;600;700&display=swap` }
  }
  if (font.fileUrl.startsWith('https://fonts.googleapis.com/')) return { kind: 'stylesheet', value: font.fileUrl }
  return { kind: 'face', value: font.fileUrl }
}

/** True when any part of the cover is set. */
export function hasCover(cover: GroupCoverData | null | undefined): cover is GroupCoverData {
  return !!cover && !!(cover.pattern || cover.imageUrl || cover.photoUrl || cover.accent || cover.font)
}
