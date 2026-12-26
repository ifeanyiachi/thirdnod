import { backdropTone, composite, contrastRatio, parseHex } from './group-reveal'

/** Pure rules for the envelope a group nod's recipient opens (`/n/group/{groupId}`). */

/** Above this many nods, a single bar replaces the marks and the name list shows a window. */
export const BIG_GROUP = 10
export const RAIL_SIZE = 8

/** localStorage key listing the nods this device has already read on a card. */
export function readNodsKey(groupId: string): string {
  return `thirdnod:group-read:${groupId}`
}

/** "Tobi", "Tobi and Kemi", "Tobi, Kemi, Daniel and 5 others". */
export function namesLine(names: string[]): string {
  if (names.length === 0) return 'Someone'
  if (names.length === 1) return names[0]!
  const rest = names.length - 3
  if (rest <= 0) return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  return `${names.slice(0, 3).join(', ')} and ${rest} ${rest === 1 ? 'other' : 'others'}`
}

/** Where the list of names starts, so the current one stays in view. */
export function railStart(current: number, total: number): number {
  if (total <= BIG_GROUP) return 0
  return Math.max(0, Math.min(current - 3, total - RAIL_SIZE))
}

const INK = '#1e1a17'
const WHITE = '#ffffff'
const SMALL_TEXT = 4.6

const toHex = (rgb: readonly number[]) => `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`

/**
 * A screen's colour and the text colour that reads on it. A colour in the middle, where neither
 * ink nor white is clear enough for small text, is moved a little until one is.
 */
export function groundColor(hex: string, whiteText = false): { color: string; text: string } {
  let rgb = parseHex(hex)
  if (!rgb) return { color: INK, text: WHITE }
  const pale = !whiteText && backdropTone(hex, false) === 'pale'
  const text = pale ? INK : WHITE
  const toward = parseHex(pale ? WHITE : INK)!
  while (contrastRatio(parseHex(text)!, rgb) < SMALL_TEXT) rgb = composite(toward, 0.08, rgb)
  return { color: toHex(rgb), text }
}
