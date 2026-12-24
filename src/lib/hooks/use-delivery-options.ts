import { useEffect, useState } from 'react'
import { calculateShipping } from '@/lib/order.functions'

type Places = Awaited<ReturnType<typeof calculateShipping>>['places']

const RETRY_DELAYS_MS = [500, 1500]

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
  const [attempt, setAttempt] = useState(0)
  const ready = enabled && country !== '' && state.trim() !== ''

  useEffect(() => {
    setPlaces(null)
    setFailed(false)
    setLoading(ready)
    if (!ready) return
    let current = true
    let timer: ReturnType<typeof setTimeout>
    // A dropped connection fails once and then works, so try again before saying so.
    const load = async (tries: number) => {
      try {
        const result = await calculateShipping({ data: { countryCode: country, state } })
        if (!current) return
        setPlaces(result.places)
      } catch (err) {
        if (!current) return
        const delay = RETRY_DELAYS_MS[tries]
        if (delay !== undefined) {
          timer = setTimeout(() => void load(tries + 1), delay)
          return
        }
        console.error('Delivery prices failed to load', err)
        setFailed(true)
      }
      setLoading(false)
    }
    timer = setTimeout(() => void load(0), typedState ? 500 : 0)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [country, state, ready, attempt])

  const areas = (places ?? []).flatMap((place) => (place.area ? [place.area] : []))
  const rates = places?.find((place) => place.area === (areas.length > 0 ? area : null))?.rates ?? []
  const rate = rates.find((r) => r.id === pickedRateId) ?? rates[0] ?? null
  const message = failed
    ? "We couldn't get delivery prices."
    : places && places.length === 0
      ? "We don't deliver to this address yet"
      : null

  return { areas, rates, rate, setRateId, loading, message, retry: failed ? () => setAttempt((n) => n + 1) : null }
}
