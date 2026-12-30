import { describe, expect, it } from 'vitest'
import { toWhatsAppNumber } from './whatsapp-number'

describe('toWhatsAppNumber', () => {
  it.each([
    ['+234 803 555 0142', '+2348035550142'],
    ['+234 0803-555-0142', '+2348035550142'],
    ['0803 555 0142', '+2348035550142'],
    ['2348035550142', '+2348035550142'],
    ['00234 803 555 0142', '+2348035550142'],
    ['+44 07911 123456', '+447911123456'],
    ['+1 (415) 555-0142', '+14155550142'],
    // Italy keeps its leading 0.
    ['+39 06 1234 5678', '+390612345678'],
  ])('reads %s as %s', (typed, number) => {
    expect(toWhatsAppNumber(typed)).toBe(number)
  })

  it.each([null, undefined, '', 'n/a', '+234', '12345', '+234 803 555 0142 0142 99'])('refuses %s', (typed) => {
    expect(toWhatsAppNumber(typed)).toBeNull()
  })
})
