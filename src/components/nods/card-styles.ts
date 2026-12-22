import type { CSSProperties } from 'react'
import { fontStack } from '@/lib/hooks/use-load-fonts'
import { FALLBACK_BG_COLOR } from '@/lib/constants'

/** The backdrop behind the card: a solid colour or a background image. */
export function cardBackgroundStyle(
  bg: { colorHex: string | null; fileUrl: string | null } | null,
): CSSProperties {
  if (bg?.colorHex) return { backgroundColor: bg.colorHex }
  if (bg?.fileUrl) {
    return { backgroundImage: `url(${bg.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  }
  return { backgroundColor: FALLBACK_BG_COLOR }
}

/** The card itself: the paper swatch (an image or a solid colour) and the chosen font. */
export function cardPaperStyle(
  swatch: { previewUrl: string | null; colorHex?: string | null } | null,
  font: { familyName: string } | null,
): CSSProperties {
  return {
    ...(font ? { fontFamily: fontStack(font) } : {}),
    ...(swatch?.previewUrl
      ? { backgroundImage: `url(${swatch.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : swatch?.colorHex
        ? { backgroundColor: swatch.colorHex }
        : {}),
  }
}
