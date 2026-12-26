const STORAGE_KEY = 'thirdnod:guest-key'
let current: string | null = null

/** This browser's random key: how a guest gets their own reactions and comments back. Browser only. */
export function getGuestKey(): string {
  if (current) return current
  try {
    current = localStorage.getItem(STORAGE_KEY)
  } catch {
    // Storage is blocked: the key lasts until the page is closed.
  }
  if (!current) {
    current = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('')
    try {
      localStorage.setItem(STORAGE_KEY, current)
    } catch {
      // as above
    }
  }
  return current
}
