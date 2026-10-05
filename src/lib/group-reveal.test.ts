import { describe, expect, it } from 'vitest'
import {
  PANEL,
  backdropTone,
  composite,
  contrastRatio,
  introSeenKey,
  isRevealEmoji,
  parseHex,
  GUEST_KEY_PATTERN,
} from './group-reveal'

describe('parseHex', () => {
  it('reads long and short hex, with or without #', () => {
    expect(parseHex('#c2553a')).toEqual([194, 85, 58])
    expect(parseHex('fff')).toEqual([255, 255, 255])
  })
  it('rejects junk', () => {
    expect(parseHex('red')).toBeNull()
    expect(parseHex(null)).toBeNull()
  })
})

describe('backdropTone', () => {
  it('pale colours get dark text, dark ones light text', () => {
    expect(backdropTone('#faf7f4', false)).toBe('pale')
    expect(backdropTone('#fde8da', false)).toBe('pale')
    expect(backdropTone('#1e1a17', false)).toBe('dark')
    expect(backdropTone('#28435a', false)).toBe('dark')
    // Brand coral: white reads better than ink.
    expect(backdropTone('#c2553a', false)).toBe('dark')
  })
  it('chrome text on a solid backdrop gets at least large-text contrast (3:1)', () => {
    for (let g = 0; g <= 255; g += 5) {
      const bg = [g, g, g] as [number, number, number]
      const text = backdropTone(`#${g.toString(16).padStart(2, '0').repeat(3)}`, false) === 'pale' ? PANEL.pale.text : [255, 255, 255] as [number, number, number]
      expect(contrastRatio(text, bg)).toBeGreaterThanOrEqual(3)
    }
  })
  it('images count as dark (they get a scrim); no background is the pale surface', () => {
    expect(backdropTone('#ffffff', true)).toBe('dark')
    expect(backdropTone(null, false)).toBe('pale')
  })
})

describe('message panel contrast (U6)', () => {
  // Every grey from black to white stands in for the palest and darkest backdrops.
  const greys = Array.from({ length: 52 }, (_, i) => Math.min(255, i * 5))

  for (const tone of ['pale', 'dark'] as const) {
    it(`${tone} panel keeps text at WCAG AA on any backdrop`, () => {
      const { bg, alpha, text } = PANEL[tone]
      const worst = Math.min(...greys.map((g) => contrastRatio(text, composite(bg, alpha, [g, g, g]))))
      expect(worst).toBeGreaterThanOrEqual(4.5)
    })
  }
})

describe('small helpers', () => {
  it('only the two reveal reactions are allowed', () => {
    expect(isRevealEmoji('❤️')).toBe(true)
    expect(isRevealEmoji('😢')).toBe(true)
    expect(isRevealEmoji('🎉')).toBe(false)
  })
  it('guest keys are long random tokens', () => {
    expect(GUEST_KEY_PATTERN.test('3f1c2a9e-7b4d-4e0f-9a1b-2c3d4e5f6a7b')).toBe(true)
    expect(GUEST_KEY_PATTERN.test('short')).toBe(false)
    expect(GUEST_KEY_PATTERN.test("x'; drop table--xxxxxxx")).toBe(false)
  })
  it('intro flag is per card', () => {
    expect(introSeenKey('a')).not.toBe(introSeenKey('b'))
  })
})
