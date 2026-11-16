import { describe, expect, it } from 'vitest'
import { isValidPaperColorHex } from './theme-validation.rules'
import { readNodCustomization } from './nod.types'

describe('theme validation', () => {
  it('accepts only six-digit paper colour hex values', () => {
    expect(isValidPaperColorHex('#C2553A')).toBe(true)
    expect(isValidPaperColorHex('#ffffff')).toBe(true)
    expect(isValidPaperColorHex('#12345')).toBe(false)
    expect(isValidPaperColorHex('C2553A')).toBe(false)
    expect(isValidPaperColorHex(null)).toBe(false)
  })

  it('reads legacy customization JSON without trusting malformed fields', () => {
    expect(
      readNodCustomization({
        backgroundId: 'background-id',
        swatchId: 'paper-id',
        fontId: 'font-id',
        paperType: 'solid_color',
        backgroundColor: '#fff',
      }),
    ).toEqual({
      backgroundId: 'background-id',
      swatchId: 'paper-id',
      fontId: 'font-id',
    })
    expect(readNodCustomization({ backgroundId: 42, swatchId: null })).toEqual({})
    expect(readNodCustomization(null)).toEqual({})
  })
})
