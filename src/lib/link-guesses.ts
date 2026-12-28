import { getRequestHeaders } from '@tanstack/react-start/server'
import { TOO_MANY_TRIES } from './link-tries'
import { getClientIp, isRateLimited, rateLimit } from './rate-limit'

const HOUR_MS = 60 * 60_000

/**
 * Looks up what a short link opens, or null. Wrong links are counted per visitor, and past the limit
 * even a right one is refused, so links can't be found by trying them. Opening a real link never
 * counts: many people can share one address. `find` should also return things that exist but can't be
 * opened any more, so following an old link isn't taken for guessing.
 */
export async function findByLink<T>(kind: 'gift' | 'group', find: () => Promise<T | null | undefined>): Promise<T | null> {
  const wrongLinks = { name: `${kind}-link-wrong`, key: getClientIp(getRequestHeaders()), limit: 30, windowMs: HOUR_MS }
  if (await isRateLimited(wrongLinks)) throw new Error(TOO_MANY_TRIES)

  const found = await find()
  if (found) return found

  // Someone guessing from many addresses only shows in the total. It is reported, not blocked:
  // blocking would let them stop everyone from opening their links.
  const [, everyone] = await Promise.all([
    rateLimit(wrongLinks),
    rateLimit({ name: `${kind}-link-wrong-total`, key: 'all', limit: 500, windowMs: HOUR_MS }),
  ])
  if (everyone.ok && everyone.remaining === 0) {
    console.error(`[${kind}-links] 500 wrong ${kind} links in an hour: someone may be guessing them`)
  }
  return null
}
