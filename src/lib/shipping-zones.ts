/** "Lagos", " lagos " and "Lagos State" all name the same state. */
function stateKey(state: string) {
  return state.trim().toLowerCase().replace(/\s+state$/, '')
}

/** The choice for an address in none of a state's named areas. */
export function elsewhereLabel(state: string) {
  return `Anywhere else in ${state}`
}

type ZonePlace = { states: string[] | null; area: string | null }

/**
 * What can be delivered to a state, out of the active zones for its country. One entry with
 * no area: a single price for the state (its own, or the one for all other states). Entries
 * with areas: the sender has to say which. None: no delivery there.
 */
export function deliveryPlaces<T extends ZonePlace>(zones: T[], state: string): { area: string | null; zone: T }[] {
  const key = stateKey(state)
  if (!key) return []
  const own = zones.filter((zone) => zone.states?.some((s) => stateKey(s) === key))
  if (own.length === 0) {
    const rest = zones.find((zone) => !zone.states?.length)
    return rest ? [{ area: null, zone: rest }] : []
  }
  const whole = own.find((zone) => !zone.area)
  const areas = own
    .filter((zone) => zone.area)
    .map((zone) => ({ area: zone.area, zone }))
    .sort((a, b) => a.area!.localeCompare(b.area!))
  if (areas.length === 0) return [{ area: null, zone: whole! }]
  const name = whole?.states?.find((s) => stateKey(s) === key)
  return whole ? [...areas, { area: elsewhereLabel(name ?? state.trim()), zone: whole }] : areas
}

/** The zone an address is priced by. Null while its area is missing or isn't one of the state's. */
export function pickShippingZone<T extends ZonePlace>(zones: T[], state: string, area?: string | null): T | null {
  return deliveryPlaces(zones, state).find((place) => place.area === (area || null))?.zone ?? null
}
