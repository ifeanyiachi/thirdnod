import { z } from 'zod/v4'

/**
 * Files people attach must be ones they uploaded here. A link to anywhere else would let its
 * owner see who opens a nod, when, and from which address.
 */
export function isOwnMediaUrl(raw: string, storage = process.env.R2_PUBLIC_URL): boolean {
  if (!storage) return false
  try {
    const url = new URL(raw)
    const own = new URL(`${storage.replace(/\/$/, '')}/`)
    return url.origin === own.origin && url.pathname.startsWith(own.pathname)
  } catch {
    return false
  }
}

function isTenorUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && (url.hostname === 'tenor.com' || url.hostname.endsWith('.tenor.com'))
  } catch {
    return false
  }
}

export const ownMediaUrl = z.string().max(500).refine((url) => isOwnMediaUrl(url), 'Upload the file first')

/** A GIF from our picker (Tenor), or an uploaded image. */
export const gifOrOwnMediaUrl = z.string().max(500).refine((url) => isTenorUrl(url) || isOwnMediaUrl(url), 'Use a GIF from Tenor, or upload a picture')
