import { color } from '@/lib/design/tokens'
import { FALLBACK_BG_COLOR } from '@/lib/constants'
import { fontStack } from '@/lib/hooks/use-load-fonts'
import { backdropTone } from '@/lib/group-reveal'
import type { ResolvedDefaults } from '@/lib/assets.functions'

/**
 * How a nod is drawn on the Pinboard wall: its background behind, its paper on
 * top, its font for the words. Missing choices fall back to the platform
 * default design, then to the built-in colours.
 */

export const FALLBACK_PAPER_COLOR = color.paper

export type NodBackground = { colorHex: string | null; fileUrl: string | null } | null
export type NodPaper = { colorHex?: string | null; previewUrl?: string | null } | null
export type NodFont = { id: string; familyName: string; fileUrl: string } | null

/** The cork board behind everything. */
export const BOARD_STYLE: React.CSSProperties = {
  backgroundColor: '#efe6da',
  backgroundImage: 'radial-gradient(#d8cab9 1.2px, transparent 1.2px)',
  backgroundSize: '22px 22px',
}

function imageStyle(url: string): React.CSSProperties {
  return { backgroundImage: `url(${url})`, backgroundSize: 'cover', backgroundPosition: 'center' }
}

export function backgroundStyle(bg: NodBackground, defaults: ResolvedDefaults): React.CSSProperties {
  if (bg?.colorHex) return { backgroundColor: bg.colorHex }
  if (bg?.fileUrl) return imageStyle(bg.fileUrl)
  const d = defaults.background
  if (d?.colorHex) return { backgroundColor: d.colorHex }
  if (d?.fileUrl) return imageStyle(d.fileUrl)
  return { backgroundColor: FALLBACK_BG_COLOR }
}

/** The paper the sender chose, or the default paper when they chose none. */
export function resolvePaper(paper: NodPaper, defaults: ResolvedDefaults): NodPaper {
  if (paper?.previewUrl || paper?.colorHex) return paper
  return defaults.paper ? { colorHex: defaults.paper.colorHex, previewUrl: defaults.paper.previewUrl } : null
}

export function paperStyle(paper: NodPaper): React.CSSProperties {
  if (paper?.previewUrl) return imageStyle(paper.previewUrl)
  return { backgroundColor: paper?.colorHex || FALLBACK_PAPER_COLOR }
}

/** Ink for the words on a paper: light on a dark solid paper, dark otherwise. Textures are pale. */
export function paperInk(paper: NodPaper): { ink: string; soft: string; rule: string; chip: string } {
  const dark = !paper?.previewUrl && backdropTone(paper?.colorHex, false) === 'dark'
  return dark
    ? { ink: '#f1f5f9', soft: '#cbd5e1', rule: 'rgba(241,245,249,.3)', chip: 'rgba(241,245,249,.12)' }
    : { ink: '#1e1a17', soft: '#4d443c', rule: 'rgba(30,26,23,.25)', chip: 'rgba(30,26,23,.07)' }
}

export function fontStyle(font: NodFont): React.CSSProperties | undefined {
  return font ? { fontFamily: fontStack(font) } : undefined
}

const ROTATIONS = [-1.6, 1.2, -0.6, 1.8, -1.2, 0.8, -2, 1.4, -0.8, 1, -1.4, 0.5]

/** A small, stable tilt per nod so the board looks pinned by hand. */
export function tiltFor(id: string): { rotate: number; tape: number } {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return { rotate: ROTATIONS[h % ROTATIONS.length]!, tape: h % 2 ? 3 : -4 }
}
