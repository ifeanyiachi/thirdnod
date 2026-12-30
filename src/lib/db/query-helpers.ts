import { eq, gte, isNull, sql } from 'drizzle-orm'
import { nods, nodReactions } from './schema'
import { db } from '.'

export function publishedNodConditions() {
  return [eq(nods.status, 'published'), isNull(nods.deletedAt)] as const
}

export function workspacePublishedNodConditions(workspaceId: string) {
  return [
    eq(nods.workspaceId, workspaceId),
    ...publishedNodConditions(),
  ] as const
}

export function timeFilterCondition(time: 'week' | 'month' | 'quarter' | 'all' | undefined) {
  if (time === 'week') return gte(nods.publishedAt, sql`now() - interval '7 days'`)
  if (time === 'month') return gte(nods.publishedAt, sql`now() - interval '30 days'`)
  if (time === 'quarter') return gte(nods.publishedAt, sql`now() - interval '90 days'`)
  return undefined
}

export function reactionCountSubquery() {
  return db
    .select({
      nodId: nodReactions.nodId,
      count: sql<number>`count(*)`.as('rc_count'),
    })
    .from(nodReactions)
    .groupBy(nodReactions.nodId)
    .as('rc')
}

/**
 * Whether a gift was sent with a nod: one paid for in the shop, or a gift card. A printed copy of
 * the nod isn't one. For queries on `nods`; it never says what the gift is, so it is safe to publish.
 */
export const nodHasGift = sql<boolean>`(
  EXISTS (SELECT 1 FROM gift_card_transactions WHERE gift_card_transactions.nod_id = "nods"."id")
  OR EXISTS (
    SELECT 1 FROM orders
    INNER JOIN order_items ON order_items.order_id = orders.id
    WHERE orders.nod_id = "nods"."id"
      AND orders.payment_status = 'completed'
      AND orders.status NOT IN ('cancelled', 'refunded')
      AND order_items.item_type <> 'physical_nod'
  )
)`

export function resolveDisplayName(
  displayName: string | null,
  name: string | null,
): string | null {
  return displayName || name || null
}

export function paginateResult<T>(rows: T[], limit: number, offset: number) {
  const hasMore = rows.length > limit
  return {
    items: rows.slice(0, limit),
    hasMore,
    nextOffset: hasMore ? offset + limit : null,
  }
}
