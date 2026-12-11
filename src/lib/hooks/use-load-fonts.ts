import { useEffect } from 'react'
import { fontSource, type CoverFont } from '@/lib/group-cover'

type UserFont = Pick<CoverFont, 'familyName' | 'fileUrl'>

/**
 * Loads a user-pickable font (a `fonts` row) once per page, keyed by family so the same font
 * isn't fetched twice by different components. Render it with `fontStack()`.
 */
export function loadFont(font: UserFont) {
  const family = safeFamily(font.familyName)
  const id = `font-${family.replace(/\s+/g, '-')}`
  if (!family || document.getElementById(id)) return
  const source = fontSource(font)
  if (source.kind === 'stylesheet') {
    const link = document.createElement('link')
    link.id = id
    link.rel = 'stylesheet'
    link.href = source.value
    document.head.appendChild(link)
    return
  }
  try {
    if (new URL(source.value).protocol !== 'https:') return
  } catch {
    return
  }
  const style = document.createElement('style')
  style.id = id
  style.textContent = `@font-face { font-family: '${family}'; src: url('${CSS.escape(source.value)}'); font-display: swap; }`
  document.head.appendChild(style)
}

/** A user font with the brand face as fallback while it loads (or if it fails). */
export function fontStack(font: Pick<CoverFont, 'familyName'>) {
  return `'${safeFamily(font.familyName)}', var(--font-sans)`
}

function safeFamily(name: string) {
  return name.replace(/[^a-zA-Z0-9 _-]/g, '')
}

export function useLoadFont(font: UserFont | null | undefined) {
  useEffect(() => {
    if (font) loadFont(font)
  }, [font])
}

export function useLoadFonts(fonts: UserFont[]) {
  useEffect(() => {
    fonts.forEach(loadFont)
  }, [fonts])
}
