export type NodCustomization = {
  backgroundId?: string
  /** Persisted legacy key; this ID points to a paper row in nod_swatches. */
  swatchId?: string
  fontId?: string
}

/** Safely reads legacy JSON customization without trusting unknown values. */
export function readNodCustomization(value: unknown): NodCustomization {
  if (!value || typeof value !== 'object') return {}
  const raw = value as Record<string, unknown>
  return {
    ...(typeof raw.backgroundId === 'string' ? { backgroundId: raw.backgroundId } : {}),
    ...(typeof raw.swatchId === 'string' ? { swatchId: raw.swatchId } : {}),
    ...(typeof raw.fontId === 'string' ? { fontId: raw.fontId } : {}),
  }
}
