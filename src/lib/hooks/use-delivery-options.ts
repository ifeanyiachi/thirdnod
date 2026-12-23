import { useEffect, useState } from 'react'
import { calculateShipping } from '@/lib/order.functions'

type Places = Awaited<ReturnType<typeof calculateShipping>>['places']

/**
 * Delivery choices for a checkout address. Nothing is priced until the state is known, and,
 * where a state is priced by area, the area too. The cheapest rate starts selected.
 */
export function useDeliveryOptions({
  country,
  state,
  area,
  typedState,
  enabled = true,
}: {
  country: string
  state: string
  area: string
  /** The state is typed, not picked: wait for a pause before asking. */
  typedState: boolean
  enabled?: boolean
}) {
  const [places, setPlaces] = useState<Places | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const [pickedRateId, setRateId] = useState<string | null>(null)
  const ready = enabled && country !== '' && state.trim() !== ''

  useEffect(() => {
    setPlaces(null)
    setFailed(false)
    setLoading(ready)
    if (!ready) return
    let current = true
    const timer = setTimeout(() => {
      calculateShipping({ data: { countryCode: country, state } })
        .then((result) => { if (current) setPlaces(result.places) })
        .catch(() => { if (current) setFailed(true) })
        .finally(() => { if (current) setLoading(false) })
    }, typedState ? 500 : 0)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [country, state, ready])

  const areas = (places ?? []).flatMap((place) => (place.area ? [place.area] : []))
  const rates = places?.find((place) => place.area === (areas.length > 0 ? area : null))?.rates ?? []
  const rate = rates.find((r) => r.id === pickedRateId) ?? rates[0] ?? null
  const message = failed
    ? "We couldn't get delivery prices. Choose the state again to retry."
    : places && places.length === 0
      ? "We don't deliver to this address yet"
      : null

  return { areas, rates, rate, setRateId, loading, message }
}
