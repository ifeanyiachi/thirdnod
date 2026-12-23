import type { PhysicalDeliveryType } from '@/lib/schemas/enums'

/** platform_settings key; written by the admin panel (Shop → Shipping → Nod copies). */
export const PHYSICAL_COPY_PRICES_KEY = 'physical_copy_prices'
export const PHYSICAL_COPY_CURRENCY = 'NGN'

export const PHYSICAL_COPY_LABELS: Record<PhysicalDeliveryType, string> = {
  printed: 'Printed',
  handwritten: 'Handwritten',
}

/** Price of each copy, before delivery. Null: no price is set, so it isn't offered. */
export type PhysicalCopyPrices = Record<PhysicalDeliveryType, number | null>

export function parseCopyPrices(value: unknown): PhysicalCopyPrices {
  const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const price = (v: unknown) => {
    const n = typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN
    return Number.isFinite(n) && n > 0 ? n : null
  }
  return { printed: price(raw.printed), handwritten: price(raw.handwritten) }
}

// An order line has no field for the kind of copy, so the order's internal note
// carries it, where whoever packs the order also reads it.
export function copyNote(type: PhysicalDeliveryType) {
  return `Physical copy: ${PHYSICAL_COPY_LABELS[type]}`
}

export function copyTypeFromNote(note: string | null | undefined): PhysicalDeliveryType | null {
  const match = note?.match(/^Physical copy: (Printed|Handwritten)\b/m)
  return match ? (match[1]!.toLowerCase() as PhysicalDeliveryType) : null
}
