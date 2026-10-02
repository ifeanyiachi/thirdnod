import type { GiftItem } from './gift-cart.types'

export type NodContext = {
  message: string
  recipientName: string
  giftItems: GiftItem[]
}

export type VisibilityConfig = Record<
  string,
  { enabled: boolean; requireAuth: boolean }
>

export type AiPlacement = 'nodCreation' | 'shop' | 'workspaceNods'

/**
 * Signed-out visitors may use AI at a placement only when the admin enabled it
 * and turned "Require authentication" off. Missing config means auth required.
 */
export function guestAiAllowed(visibility: VisibilityConfig | null | undefined, placement: string): boolean {
  const entry = visibility?.[placement]
  return !!entry?.enabled && entry.requireAuth === false
}

/**
 * The admin's per-IP AI limit for signed-out visitors, as rate-limit options.
 * Null means unlimited: no limit or no period set, matching the admin's other limits.
 */
export function guestAiRateLimit(settings: {
  guestMessageLimit: number | null
  guestLimitPeriod: string | null
}): { name: string; limit: number; windowMs: number } | null {
  const windowMs =
    settings.guestLimitPeriod === 'hourly' ? 60 * 60_000
    : settings.guestLimitPeriod === 'daily' ? 24 * 60 * 60_000
    : null
  if (!settings.guestMessageLimit || !windowMs) return null
  return { name: `ai-guest:${settings.guestLimitPeriod}`, limit: settings.guestMessageLimit, windowMs }
}
