import { describe, expect, it } from 'vitest'
import { groundColor, namesLine, railStart } from './group-envelope'
import { contrastRatio, parseHex } from './group-reveal'
import { COVER_ACCENTS } from './group-cover'

describe('namesLine', () => {
  it('names up to three people, then counts the rest', () => {
    expect(namesLine(['Tobi'])).toBe('Tobi')
    expect(namesLine(['Tobi', 'Kemi'])).toBe('Tobi and Kemi')
    expect(namesLine(['Tobi', 'Kemi', 'Daniel'])).toBe('Tobi, Kemi and Daniel')
    expect(namesLine(['Tobi', 'Kemi', 'Daniel', 'Ngozi'])).toBe('Tobi, Kemi, Daniel and 1 other')
    expect(namesLine(['Tobi', 'Kemi', 'Daniel', 'Ngozi', 'Sam'])).toBe('Tobi, Kemi, Daniel and 2 others')
  })
})

describe('railStart', () => {
  it('shows everyone in a small group', () => {
    expect(railStart(9, 10)).toBe(0)
  })
  it('keeps the current name in an 8-name window', () => {
    for (let i = 0; i < 30; i++) {
      const from = railStart(i, 30)
      expect(from).toBeGreaterThanOrEqual(0)
      expect(from + 8).toBeLessThanOrEqual(30)
      expect(i).toBeGreaterThanOrEqual(from)
      expect(i).toBeLessThan(from + 8)
    }
  })
})

describe('groundColor', () => {
  const contrast = (g: { color: string; text: string }) => contrastRatio(parseHex(g.text)!, parseHex(g.color)!)
  it('small text reads on every grey', () => {
    for (let g = 0; g <= 255; g += 5) {
      expect(contrast(groundColor(`#${g.toString(16).padStart(2, '0').repeat(3)}`))).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('white text reads on every cover accent', () => {
    for (const accent of COVER_ACCENTS) {
      const ground = groundColor(accent, true)
      expect(ground.text).toBe('#ffffff')
      expect(contrast(ground)).toBeGreaterThanOrEqual(4.5)
    }
  })
  it('leaves a clear colour alone', () => {
    expect(groundColor('#2f7f86', true).color).toBe('#2f7f86')
  })
})
