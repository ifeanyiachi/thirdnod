import { describe, expect, it } from 'vitest'
import { usablePresets } from './theme-presets'

const assets = { backgrounds: [{ id: 'b1' }], papers: [{ id: 'p1' }], fonts: [{ id: 'f1' }] }
const preset = { id: '1', name: 'Garden', backgroundId: 'b1', swatchId: 'p1', fontId: 'f1', isActive: true }

describe('usablePresets', () => {
  it('keeps active presets, including ones that leave parts to the default', () => {
    const partial = { id: '2', name: 'Plain', backgroundId: null, isActive: true }
    expect(usablePresets([preset, partial], assets).map((p) => p.id)).toEqual(['1', '2'])
  })

  it('drops inactive presets and ones pointing at a removed or hidden asset', () => {
    expect(usablePresets([{ ...preset, isActive: false }, { ...preset, swatchId: 'gone' }], assets)).toEqual([])
  })

  it('ignores malformed settings', () => {
    expect(usablePresets(null, assets)).toEqual([])
    expect(usablePresets([null, { name: 'no id' }], assets)).toEqual([])
  })
})
