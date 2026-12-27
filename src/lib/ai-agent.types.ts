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

/** What people get while the admin hasn't set a limit: AI is paid for, so there always is one. */
export const DEFAULT_AI_LIMITS = { user: 50, guest: 20 }

export function userAiLimit(settings: {
  userMessageLimit: number | null
  userLimitPeriod: string | null
  userLimitExpiresAt: Date | null
}): { limit: number; period: string } {
  const expired = !!settings.userLimitExpiresAt && new Date() > settings.userLimitExpiresAt
  if (!settings.userMessageLimit || !settings.userLimitPeriod || expired) return { limit: DEFAULT_AI_LIMITS.user, period: 'daily' }
  return { limit: settings.userMessageLimit, period: settings.userLimitPeriod }
}

/** The per-IP AI limit for signed-out visitors, as rate-limit options. */
export function guestAiRateLimit(settings: {
  guestMessageLimit: number | null
  guestLimitPeriod: string | null
}): { name: string; limit: number; windowMs: number } {
  const windowMs =
    settings.guestLimitPeriod === 'hourly' ? 60 * 60_000
    : settings.guestLimitPeriod === 'daily' ? 24 * 60 * 60_000
    : null
  if (!settings.guestMessageLimit || !windowMs) {
    return { name: 'ai-guest:daily', limit: DEFAULT_AI_LIMITS.guest, windowMs: 24 * 60 * 60_000 }
  }
  return { name: `ai-guest:${settings.guestLimitPeriod}`, limit: settings.guestMessageLimit, windowMs }
}
