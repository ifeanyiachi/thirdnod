/** Images, voice notes and fonts people see are our own uploads, or one of these. */
const IMAGE_HOSTS = ['https://lh3.googleusercontent.com', 'https://*.tenor.com']

/**
 * What a page may load and run. Only our files and scripts carrying this response's nonce run, so
 * a script someone manages to slip into a page does nothing. Styles stay open: React and the font
 * picker write them inline.
 */
export function pageContentPolicy(nonce: string, storageUrl: string | undefined): string {
  const storage = storageUrl ? [new URL(storageUrl).origin] : []
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    ["img-src 'self' data: blob:", ...storage, ...IMAGE_HOSTS].join(' '),
    ["font-src 'self' data: https://fonts.gstatic.com", ...storage].join(' '),
    "connect-src 'self'",
    ["media-src 'self' blob:", ...storage].join(' '),
    "form-action 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ')
}

/** For everything that isn't one of our pages (data, images, error text): it runs nothing. */
export const DATA_CONTENT_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'"
