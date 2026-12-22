import { describe, expect, it } from 'vitest'
import { copyNote, copyTypeFromNote, parseCopyPrices } from './physical-copy'

describe('parseCopyPrices', () => {
  it('reads prices saved as strings or numbers', () => {
    expect(parseCopyPrices({ printed: '3500.00', handwritten: 6000 })).toEqual({ printed: 3500, handwritten: 6000 })
  })
  it('treats missing, zero, negative and malformed prices as not offered', () => {
    const none = { printed: null, handwritten: null }
    expect(parseCopyPrices(null)).toEqual(none)
    expect(parseCopyPrices({ printed: 0, handwritten: '' })).toEqual(none)
    expect(parseCopyPrices({ printed: -5, handwritten: 'free' })).toEqual(none)
  })
})

describe('copy note', () => {
  it('round-trips the kind of copy, even after staff add to the note', () => {
    expect(copyTypeFromNote(copyNote('handwritten'))).toBe('handwritten')
    expect(copyTypeFromNote(`Call first\n${copyNote('printed')}\nPacked`)).toBe('printed')
    expect(copyTypeFromNote('Leave at the gate')).toBeNull()
    expect(copyTypeFromNote(null)).toBeNull()
  })
})
