/** platform_settings key; written by the admin panel (Shop → Shipping). */
export const UNKNOWN_ADDRESS_PRICE_KEY = 'unknown_address_delivery_price'

/** These gifts are delivered in Nigeria only: one price has to cover wherever it turns out to be. */
export const UNKNOWN_ADDRESS_COUNTRY = 'NG'
/** The same, as people's saved addresses spell it. */
export const SAVED_ADDRESS_COUNTRY = 'Nigeria'
export const UNKNOWN_ADDRESS_CURRENCY = 'NGN'

/** What delivery costs when the sender doesn't know the address. Null: no price is set, so it isn't offered. */
export function parseUnknownAddressPrice(value: unknown): number | null {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>).price : null
  const price = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN
  return Number.isFinite(price) && price > 0 ? price : null
}
