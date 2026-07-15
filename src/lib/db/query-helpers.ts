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
      count: sql<number>`count(*)`.as('reaction_count'),
    })
    .from(nodReactions)
    .groupBy(nodReactions.nodId)
    .as('rc')
}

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
