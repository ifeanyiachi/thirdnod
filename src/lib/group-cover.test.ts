import { describe, expect, it } from 'vitest'
import {
  fontSource,
  hasCover,
  pickDefaultDesign,
  sortDesignsForOccasion,
  toCoverDesign,
  type CoverDesign,
} from './group-cover'

const design = (id: string, occasions: string[]): CoverDesign => ({
  id,
  name: id,
  pattern: id,
  imageUrl: null,
  accent: null,
  occasions,
})

const designs = [
  design('confetti', ['birthday', 'congratulations']),
  design('waves', ['farewell']),
  design('sunburst', ['congratulations']),
  design('grid', []),
]

describe('toCoverDesign', () => {
  it('reads a tagged pattern row', () => {
    expect(
      toCoverDesign({
        id: 'a',
        name: 'Cover: Confetti',
        fileUrl: null,
        metadata: { groupCover: true, pattern: 'confetti', accent: '#c2553a', occasions: ['birthday', 7] },
      }),
    ).toEqual({ id: 'a', name: 'Confetti', pattern: 'confetti', imageUrl: null, accent: '#c2553a', occasions: ['birthday'] })
  })

  it('accepts an image cover and drops a bad accent', () => {
    expect(
      toCoverDesign({ id: 'b', name: 'Gold leaf', fileUrl: 'https://x/leaf.webp', metadata: { groupCover: true, accent: 'red' } }),
    ).toMatchObject({ pattern: null, imageUrl: 'https://x/leaf.webp', accent: null, occasions: [] })
  })

  it('ignores card backgrounds and empty cover rows', () => {
    expect(toCoverDesign({ id: 'c', name: 'Teal', fileUrl: 'https://x/t.webp', metadata: {} })).toBeNull()
    expect(toCoverDesign({ id: 'd', name: 'Empty', fileUrl: null, metadata: { groupCover: true } })).toBeNull()
    expect(toCoverDesign({ id: 'e', name: 'Null', fileUrl: null, metadata: null })).toBeNull()
  })
})

describe('sortDesignsForOccasion', () => {
  it("puts the occasion's designs first, keeping order", () => {
    expect(sortDesignsForOccasion(designs, 'congratulations').map((d) => d.id)).toEqual([
      'confetti',
      'sunburst',
      'waves',
      'grid',
    ])
    expect(sortDesignsForOccasion(designs, null)).toBe(designs)
  })
})

describe('pickDefaultDesign', () => {
  it("picks within the occasion's set, so two cards can differ", () => {
    expect(pickDefaultDesign(designs, 'congratulations', () => 0)?.id).toBe('confetti')
    expect(pickDefaultDesign(designs, 'congratulations', () => 0.99)?.id).toBe('sunburst')
  })

  it('falls back to every design when the occasion has none, and to null with none at all', () => {
    expect(pickDefaultDesign(designs, 'custom', () => 0.99)?.id).toBe('grid')
    expect(pickDefaultDesign(designs, null, () => 0.3)?.id).toBe('waves')
    expect(pickDefaultDesign([], 'birthday')).toBeNull()
  })

  it('never runs past the end of the pool', () => {
    expect(pickDefaultDesign(designs, 'farewell', () => 1)?.id).toBe('waves')
  })
})

describe('fontSource', () => {
  it('handles the three fileUrl forms', () => {
    expect(fontSource({ id: '1', familyName: 'Dancing Script', fileUrl: 'google:Dancing+Script' })).toEqual({
      kind: 'stylesheet',
      value: 'https://fonts.googleapis.com/css2?family=Dancing+Script:wght@400;500;600;700&display=swap',
    })
    const css = 'https://fonts.googleapis.com/css2?family=Caveat:wght@400;500;600;700&display=swap'
    expect(fontSource({ id: '2', familyName: 'Caveat', fileUrl: css })).toEqual({ kind: 'stylesheet', value: css })
    expect(fontSource({ id: '3', familyName: 'Mine', fileUrl: 'https://cdn/mine.woff2' })).toEqual({
      kind: 'face',
      value: 'https://cdn/mine.woff2',
    })
  })
})

describe('hasCover', () => {
  it('is false for no cover or an all-empty one', () => {
    expect(hasCover(null)).toBe(false)
    expect(hasCover({ designId: null, pattern: null, imageUrl: null, accent: null, font: null, photoUrl: null })).toBe(false)
    expect(hasCover({ designId: 'x', pattern: 'grid', imageUrl: null, accent: null, font: null, photoUrl: null })).toBe(true)
  })
})
