import { recordOperationalMetric } from './operational-metrics'

/**
 * Short-lived, process-local read cache.
 *
 * The cache deliberately only stores read models and public/catalog data. It
 * is an optimization, not a source of truth: entries have a hard TTL and all
 * writes remain authoritative in PostgreSQL. The outbox invalidation handler
 * clears entries on the instance that processes the event; the TTL bounds
 * staleness on other instances and at the CDN.
 */
export type CacheNamespace =
  | 'catalog'
  | 'workspace_settings'
  | 'public_wall'
  | 'public_profile'
  | 'analytics'

type CacheEntry = {
  value: unknown
  expiresAt: number
}

const entries = new Map<string, CacheEntry>()
const counters = new Map<string, number>()
const CACHE_METRIC_FLUSH_THRESHOLD = 20
// Keys include searches and page cursors, so without a cap anyone could fill the memory.
const MAX_ENTRIES = 500

function makeRoom(now: number) {
  if (entries.size < MAX_ENTRIES) return
  for (const [key, entry] of entries) if (entry.expiresAt <= now) entries.delete(key)
  // A Map keeps the order things were added in: the oldest go first.
  for (const key of entries.keys()) {
    if (entries.size < MAX_ENTRIES) return
    entries.delete(key)
  }
}

function metric(
  namespace: CacheNamespace,
  name: 'cache_hit' | 'cache_miss' | 'cache_invalidation_failure',
  metadata: Record<string, unknown> = {},
) {
  const counterKey = `${namespace}:${name}`
  const count = (counters.get(counterKey) ?? 0) + 1
  counters.set(counterKey, count)
  if (count < CACHE_METRIC_FLUSH_THRESHOLD && name !== 'cache_invalidation_failure') return

  counters.set(counterKey, 0)
  // Cache observability must never make a read fail. Aggregate samples so a
  // cache hit does not become a database write on every request.
  void recordOperationalMetric({
    module: 'platform',
    metric: name,
    value: count,
    metadata: { namespace, ...metadata },
  }).catch(() => undefined)
}

function namespacePrefix(namespace: CacheNamespace) {
  return `thirdnod:${namespace}:`
}

export function cacheKey(namespace: CacheNamespace, key: string) {
  return `${namespacePrefix(namespace)}${key}`
}

export async function getOrSetCached<T>(input: {
  namespace: CacheNamespace
  key: string
  ttlMs: number
  loader: () => Promise<T>
}): Promise<T> {
  const fullKey = cacheKey(input.namespace, input.key)
  const now = Date.now()
  const existing = entries.get(fullKey)
  if (existing && existing.expiresAt > now) {
    metric(input.namespace, 'cache_hit', { key: input.key })
    return existing.value as T
  }

  if (existing) entries.delete(fullKey)
  metric(input.namespace, 'cache_miss', { key: input.key })

  const value = await input.loader()
  if (input.ttlMs > 0) {
    makeRoom(now)
    entries.set(fullKey, { value, expiresAt: now + input.ttlMs })
  }
  return value
}

export function invalidateCache(input: {
  namespace: CacheNamespace
  key?: string
}) {
  const prefix = input.key
    ? cacheKey(input.namespace, input.key)
    : namespacePrefix(input.namespace)
  let invalidated = 0
  for (const key of entries.keys()) {
    if (key === prefix || (!input.key && key.startsWith(prefix)) || (input.key && key.startsWith(`${prefix}:`))) {
      entries.delete(key)
      invalidated++
    }
  }
  return invalidated
}

export function clearReadCacheForTests() {
  entries.clear()
  counters.clear()
}

export function getReadCacheStats() {
  const now = Date.now()
  let active = 0
  for (const [key, entry] of entries) {
    if (entry.expiresAt <= now) entries.delete(key)
    else active++
  }
  return {
    activeEntries: active,
    pendingMetricSamples: Array.from(counters.values()).reduce((sum, value) => sum + value, 0),
  }
}

export async function invalidateCacheFromEvent(payload: {
  namespace: CacheNamespace
  key?: string
}) {
  try {
    return invalidateCache(payload)
  } catch (error) {
    metric(payload.namespace, 'cache_invalidation_failure', {
      key: payload.key ?? null,
      error: error instanceof Error ? error.message : 'Unknown error',
    })
    throw error
  }
}

export function publicReadCacheControl(maxAgeSeconds: number, staleWhileRevalidateSeconds: number) {
  return `public, max-age=${maxAgeSeconds}, s-maxage=${maxAgeSeconds}, stale-while-revalidate=${staleWhileRevalidateSeconds}`
}
