import { enqueueOutboxEvent, type OutboxDatabase } from './outbox'
import type { CacheNamespace } from './cache'

/** Write cache invalidation in the same transaction as the source mutation. */
export function enqueueCacheInvalidation(
  input: {
    namespace: CacheNamespace
    key?: string
    reason: string
    aggregateType?: string
    aggregateId?: string
  },
  database?: OutboxDatabase,
) {
  return enqueueOutboxEvent(
    {
      eventType: 'cache.invalidated.v1',
      aggregateType: input.aggregateType ?? 'cache',
      aggregateId: input.aggregateId ?? input.key ?? input.namespace,
      dedupeKey: `cache:${input.namespace}:${input.key ?? '*'}:${input.reason}:${new Date().toISOString()}`,
      payload: {
        namespace: input.namespace,
        ...(input.key ? { key: input.key } : {}),
        reason: input.reason,
      },
    },
    database,
  )
}
