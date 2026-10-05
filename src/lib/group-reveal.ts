/**
 * Pure rules for the recipient's reveal (Phase 6): which reactions exist, how a
 * card's message stays readable on its backdrop (U6), and the once-per-device
 * intro flag (B11).
 */

/** The reactions a recipient can leave on a card. Stored by emoji in nod_reactions. */
export const REVEAL_REACTIONS = [
  { emoji: '❤️', label: 'Love it' },
  { emoji: '😢', label: 'Made me cry' },
] as const

export type RevealEmoji = (typeof REVEAL_REACTIONS)[number]['emoji']

export function isRevealEmoji(emoji: string): emoji is RevealEmoji {
  return REVEAL_REACTIONS.some((r) => r.emoji === emoji)
}

/** "Love it", or the emoji itself for reactions left before Phase 6. */
export function revealReactionLabel(emoji: string): string {
  return REVEAL_REACTIONS.find((r) => r.emoji === emoji)?.label ?? emoji
}

/** A guest's browser key: random, URL-safe, long enough not to collide. */
export const GUEST_KEY_PATTERN = /^[A-Za-z0-9_-]{16,64}$/

/** localStorage key marking that this device has seen a card's intro. */
export function introSeenKey(groupId: string): string {
  return `thirdnod:group-opened:${groupId}`
}

type Rgb = [number, number, number]

export function parseHex(hex: string | null | undefined): Rgb | null {
  if (!hex) return null
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) return null
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join('') : m[1]!
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
export function relativeLuminance([r, g, b]: Rgb): number {
  const lin = (c: number) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [relativeLuminance(a), relativeLuminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

/** Paint `top` at `alpha` over `bottom`. */
export function composite(top: Rgb, alpha: number, bottom: Rgb): Rgb {
  return top.map((c, i) => Math.round(c * alpha + bottom[i]! * (1 - alpha))) as Rgb
}

const INK: Rgb = [30, 26, 23]
const WHITE: Rgb = [255, 255, 255]

/**
 * Whether a card's backdrop is pale or dark: a solid colour is pale when our
 * ink out-contrasts white on it. An image can't be measured here, so it gets a
 * dark scrim and counts as dark. No background = the pale occasion surface.
 */
export function backdropTone(colorHex: string | null | undefined, hasImage: boolean): 'pale' | 'dark' {
  if (hasImage) return 'dark'
  const rgb = parseHex(colorHex)
  if (!rgb) return 'pale'
  return contrastRatio(INK, rgb) > contrastRatio(WHITE, rgb) ? 'pale' : 'dark'
}

/** Panel + text colours per tone. Opaque enough that the backdrop can't sink the text. */
export const PANEL = {
  pale: { bg: WHITE, alpha: 0.94, text: INK },
  dark: { bg: INK, alpha: 0.82, text: [250, 247, 244] as Rgb },
} as const
