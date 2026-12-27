const BASE = 'http://this-app.invalid'

/**
 * A path on this site from a URL parameter, or null. Browsers read `/\\evil.example` and
 * `/<tab>/evil.example` as other sites, so this asks the URL parser instead of matching text.
 */
export function safeRedirectPath(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null
  let url: URL
  try {
    url = new URL(raw, BASE)
  } catch {
    return null
  }
  // `/.//evil.example` stays on this site but its path is `//evil.example`, which wouldn't.
  if (url.origin !== BASE || url.pathname.startsWith('//')) return null
  return url.pathname + url.search + url.hash
}
