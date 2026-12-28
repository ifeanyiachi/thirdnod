import { describe, expect, it } from 'vitest'
import { parseUnknownAddressPrice } from './unknown-address'

describe('parseUnknownAddressPrice', () => {
  it('reads the price the admin panel saves', () => {
    expect(parseUnknownAddressPrice({ price: '2500' })).toBe(2500)
    expect(parseUnknownAddressPrice({ price: 2500.5 })).toBe(2500.5)
  })
  it('is null when it is missing, empty or not a price, so the option stays hidden', () => {
    for (const value of [null, undefined, {}, { price: null }, { price: '' }, { price: '0' }, { price: -5 }, { price: 'free' }, 2500]) {
      expect(parseUnknownAddressPrice(value)).toBeNull()
    }
  })
})
