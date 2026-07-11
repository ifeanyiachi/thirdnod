// ── File upload limits ──────────────────────────────────────────────────
export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const ALLOWED_CONTRIBUTION_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const ALLOWED_AUDIO_TYPES = ['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav']
export const MAX_IMAGE_SIZE_MB = 10
export const MAX_AVATAR_SIZE_MB = 5
export const MAX_AUDIO_SIZE_MB = 10

// ── Brand ───────────────────────────────────────────────────────────────
export const FALLBACK_BG_COLOR = '#fde8da'
export const BRAND_COLOR = 'oklch(0.61 0.17 25)'
export const APP_DOMAIN = 'thirdnod.com'

export function getProfileUrl(user: { username: string | null; name: string }): string {
  return user.username
    ? `${APP_DOMAIN}/u/${user.username}`
    : `${APP_DOMAIN}/u/${user.name.toLowerCase().replace(/\s+/g, '')}`
}
