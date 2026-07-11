import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, desc, eq, isNull, sql, or, ilike } from 'drizzle-orm'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { publishedNodConditions, timeFilterCondition, reactionCountSubquery } from './db/query-helpers'
import { nods, nodRecipients, designAssets, nodSwatches, users } from './db/schema'

const PAGE_SIZE = 24

const wallFiltersSchema = z.object({
  search: z.string().max(200).optional(),
  time: z.enum(['all', 'week', 'month']).optional(),
  sort: z.enum(['recent', 'popular', 'featured']).optional(),
  offset: z.number().int().min(0).optional(),
})

export type WallFilters = z.infer<typeof wallFiltersSchema>

export const getWallNods = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => wallFiltersSchema.parse(data))
  .handler(async ({ data: filters }) => {
    const { ok } = rateLimitByHeaders(getRequestHeaders(), { name: 'public-wall', limit: 60, windowMs: 60_000 })
    if (!ok) throw new Error('Too many requests')

    const timeFilter = timeFilterCondition(filters.time)
    const conditions = [
      ...publishedNodConditions(),
      isNull(nods.workspaceId),
      eq(nods.hiddenFromWall, false),
      eq(nods.nodType, 'individual'),
      ...(timeFilter ? [timeFilter] : []),
    ]

    if (filters.search?.trim()) {
      const escaped = filters.search.trim().replace(/[%_\\]/g, '\\$&')
      const term = `%${escaped}%`
      conditions.push(
        or(
          ilike(nodRecipients.recipientName, term),
          ilike(users.name, term),
          ilike(nods.summary, term),
        )!,
      )
    }

    const reactionCountSq = reactionCountSubquery()

    let query = db
      .select({
        id: nods.id,
        slug: nods.slug,
        summary: nods.summary,
        messageBody: nods.messageBody,
        publishedAt: nods.publishedAt,
        featuredOnWall: nods.featuredOnWall,
        recipientName: nodRecipients.recipientName,
        senderName: users.name,
        senderDisplayName: users.displayName,
        backgroundColorHex: designAssets.colorHex,
        backgroundFileUrl: designAssets.fileUrl,
        swatchPreviewUrl: nodSwatches.previewUrl,
        hasGiftCard: sql<boolean>`EXISTS (
          SELECT 1 FROM gift_card_transactions
          WHERE gift_card_transactions.nod_id = ${nods.id}
        )`,
        reactionCount: sql<number>`coalesce(${reactionCountSq.count}, 0)`.as('total_reactions'),
      })
      .from(nods)
      .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
      .leftJoin(users, eq(users.id, nods.senderId))
      .leftJoin(
        designAssets,
        eq(
          designAssets.id,
          sql`(${nods.customization}->>'backgroundId')::uuid`,
        ),
      )
      .leftJoin(
        nodSwatches,
        eq(
          nodSwatches.id,
          sql`(${nods.customization}->>'swatchId')::uuid`,
        ),
      )
      .leftJoin(reactionCountSq, eq(reactionCountSq.nodId, nods.id))
      .where(and(...conditions))
      .$dynamic()

    const sort = filters.sort ?? 'recent'
    if (sort === 'featured') {
      query = query.orderBy(
        desc(nods.featuredOnWall),
        desc(sql`coalesce(${reactionCountSq.count}, 0)`),
        desc(nods.publishedAt),
      )
    } else if (sort === 'popular') {
      query = query.orderBy(
        desc(sql`coalesce(${reactionCountSq.count}, 0)`),
        desc(nods.publishedAt),
      )
    } else {
      query = query.orderBy(desc(nods.publishedAt))
    }

    const offset = filters.offset ?? 0
    const rows = await query.limit(PAGE_SIZE + 1).offset(offset)

    const hasMore = rows.length > PAGE_SIZE
    const items = rows.slice(0, PAGE_SIZE).map((row) => ({
      id: row.id,
      slug: row.slug,
      summary: row.summary,
      messagePreview: row.messageBody.slice(0, 200),
      publishedAt: row.publishedAt,
      featured: row.featuredOnWall ?? false,
      recipientName: row.recipientName ?? null,
      senderName: row.senderDisplayName || row.senderName || null,
      backgroundColorHex: row.backgroundColorHex ?? null,
      backgroundFileUrl: row.backgroundFileUrl ?? null,
      swatchPreviewUrl: row.swatchPreviewUrl ?? null,
      hasGiftCard: row.hasGiftCard ?? false,
      reactionCount: Number(row.reactionCount) || 0,
    }))

    return { items, hasMore, nextOffset: hasMore ? offset + PAGE_SIZE : null }
  })
