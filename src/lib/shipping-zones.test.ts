import { describe, expect, it } from 'vitest'
import { deliveryPlaces, pickShippingZone } from './shipping-zones'

const abuja = { id: 'abuja', states: ['Abuja'], area: null }
const mainland = { id: 'mainland', states: ['Lagos'], area: 'Mainland' }
const island = { id: 'island', states: ['Lagos'], area: 'Island' }
const lagosElsewhere = { id: 'elsewhere', states: ['Lagos'], area: null }
const rest = { id: 'rest', states: null, area: null }
const all = [rest, mainland, abuja, lagosElsewhere, island]

describe('pickShippingZone', () => {
  it('prices a state with one price by its own zone, whichever order the zones come in', () => {
    expect(pickShippingZone([abuja, rest], 'Abuja')).toBe(abuja)
    expect(pickShippingZone([rest, abuja], 'Abuja')).toBe(abuja)
  })
  it('sends every state without a price to the one for all other states', () => {
    expect(pickShippingZone(all, 'Kano')).toBe(rest)
  })
  it('matches a state typed by hand', () => {
    expect(pickShippingZone(all, ' abuja state ')).toBe(abuja)
  })
  it('needs the area when a state is priced by area', () => {
    expect(pickShippingZone(all, 'Lagos')).toBeNull()
    expect(pickShippingZone(all, 'Lagos', 'Island')).toBe(island)
    expect(pickShippingZone(all, 'Lagos', 'Anywhere else in Lagos')).toBe(lagosElsewhere)
  })
  it('refuses an area the state does not have', () => {
    expect(pickShippingZone(all, 'Lagos', 'Wuse')).toBeNull()
    expect(pickShippingZone([mainland, rest], 'Lagos', 'Anywhere else in Lagos')).toBeNull()
    expect(pickShippingZone(all, 'Kano', 'Island')).toBeNull()
  })
  it('finds nothing without a state, or where nothing is priced', () => {
    expect(pickShippingZone(all, '  ')).toBeNull()
    expect(pickShippingZone([abuja], 'Kano')).toBeNull()
  })
})

describe('deliveryPlaces', () => {
  it('lists areas by name, with anywhere else last', () => {
    expect(deliveryPlaces(all, 'lagos').map((p) => p.area)).toEqual(['Island', 'Mainland', 'Anywhere else in Lagos'])
  })
  it('offers no area choice for a state with one price', () => {
    expect(deliveryPlaces(all, 'Abuja').map((p) => p.area)).toEqual([null])
  })
})
