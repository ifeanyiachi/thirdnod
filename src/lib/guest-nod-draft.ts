import type { GiftItem } from './gift-cart.types'
import type { RecipientDetails } from './recipient.types'

/**
 * A guest's in-progress nod, parked in localStorage while they verify the
 * email they just signed up with. The verification link brings them back to
 * /nods/new?resume=1, which restores it. Device-local by design: nothing is
 * written server-side until they have an account.
 */
export type GuestNodDraft = {
  message: string
  backgroundId: string | null
  swatchId: string | null
  fontId: string | null
  recipient: RecipientDetails
  giftItems: GiftItem[]
  audioDataUrl: string | null
  audioDuration: number | null
}

const KEY = 'thirdnod:guest-nod-draft'

/** Returns false when storage is unavailable or full (e.g. a large recording). */
export function saveGuestNodDraft(draft: GuestNodDraft): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(draft))
    return true
  } catch {
    // Retry without the audio, which is by far the largest field.
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...draft, audioDataUrl: null, audioDuration: null }))
    } catch {
      // Storage blocked entirely; the draft can't survive the verification hop.
    }
    return false
  }
}

/** Reads and removes the parked draft. */
export function takeGuestNodDraft(): GuestNodDraft | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    localStorage.removeItem(KEY)
    return JSON.parse(raw) as GuestNodDraft
  } catch {
    return null
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}
