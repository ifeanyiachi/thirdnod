import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, sql, or, ilike, lt } from 'drizzle-orm'
import { unionAll } from 'drizzle-orm/pg-core'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { getOrSetCached } from './cache'
import { decodeCursor, encodeCursor } from './cursor-pagination'
import { timeFilterCondition, reactionCountSubquery } from './db/query-helpers'
import { resolveGroupCovers } from './services/group-cover'
import type { GroupCoverData } from './group-cover'
import {
  nods,
  nodRecipients,
  nodReactions,
  designAssets,
  nodSwatches,
  fonts,
  users,
  groupNods,
  groupNodContributors,
  groupNodReactions,
  groupNodResponses,
} from './db/schema'

const PAGE_SIZE = 24
const PREVIEW_MAX = 480
const AVG_CHARS_PER_LINE = 25

const wallFiltersSchema = z.object({
  search: z.string().max(200).optional(),
  time: z.enum(['all', 'week', 'month']).optional(),
  sort: z.enum(['recent', 'popular', 'featured']).optional(),
  offset: z.number().int().min(0).optional(),
  cursor: z.string().max(1000).optional(),
})

export type WallFilters = z.infer<typeof wallFiltersSchema>

const wallCursorSchema = z.object({
  sort: z.enum(['recent', 'popular', 'featured']),
  id: z.string().min(1),
  publishedAt: z.string().nullable(),
  reactionCount: z.number().int().min(0),
  featured: z.boolean(),
})

type WallCursor = z.infer<typeof wallCursorSchema>

function encodeWallCursor(cursor: WallCursor): string {
  return encodeCursor(cursor)
}

function decodeWallCursor(value: string | undefined, sort: WallCursor['sort']): WallCursor | null {
  if (!value) return null
  try {
    const cursor = decodeCursor(value, wallCursorSchema)
    if (!cursor) return null
    return cursor.sort === sort ? cursor : null
  } catch {
    // Accept cursors emitted before Phase 7 for a rolling deployment.
    try {
      const legacy = wallCursorSchema.parse(JSON.parse(decodeURIComponent(value)))
      return legacy.sort === sort ? legacy : null
    } catch {
      throw new Error('Invalid wall cursor')
    }
  }
}

/**
 * Build a clean card preview from a message body: strip any HTML, collapse all
 * whitespace/newlines to single spaces, and truncate at a word boundary so the
 * preview never cuts mid-word. The full message lives on the detail page.
 */
function normalizeAndPreview(body: string): {
  text: string
  truncated: boolean
  normalizedLength: number
} {
  const normalized = body
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (normalized.length <= PREVIEW_MAX) {
    return { text: normalized, truncated: false, normalizedLength: normalized.length }
  }

  const slice = normalized.slice(0, PREVIEW_MAX)
  const lastSpace = slice.lastIndexOf(' ')
  const cut = lastSpace > PREVIEW_MAX * 0.6 ? slice.slice(0, lastSpace) : slice
  return {
    text: `${cut.trimEnd()}…`,
    truncated: true,
    normalizedLength: normalized.length,
  }
}

/**
 * Deterministic per-nod line-clamp (7–10 lines) seeded by the nod id, so the wall
 * has organic height variation even across a run of brand-new, un-engaged nods —
 * and the same nod is always the same height on every load and for every viewer.
 * Engagement (featured / well-reacted) is only an accent that bumps it taller.
 */
function clampLinesFromId(
  id: string,
  featured: boolean,
  reactionCount: number,
): number {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  const buckets = [7, 8, 8, 9, 9, 10]
  let lines = buckets[h % buckets.length]
  if (featured || reactionCount >= 10) lines = Math.min(11, lines + 1)
  return lines
}

/** The three most-used reaction emojis per nod (or group), most used first. */
function topEmojisById(rows: { id: string | null; emoji: string; count: number }[]): Map<string, string[]> {
  const byId = new Map<string, { emoji: string; count: number }[]>()
  for (const r of rows) {
    if (!r.id) continue
    const list = byId.get(r.id) ?? []
    list.push({ emoji: r.emoji, count: Number(r.count) })
    byId.set(r.id, list)
  }
  return new Map(
    [...byId].map(([id, list]) => [
      id,
      list.sort((a, b) => b.count - a.count).slice(0, 3).map((x) => x.emoji),
    ]),
  )
}

export const getWallNods = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => wallFiltersSchema.parse(data))
  .handler(async ({ data: filters }) => {
    const { ok } = await rateLimitByHeaders(getRequestHeaders(), {
      name: 'public-wall',
      limit: 60,
      windowMs: 60_000,
    })
    if (!ok) throw new Error('Too many requests')

    return getOrSetCached({
      namespace: 'public_wall',
      key: JSON.stringify({
        search: filters.search ?? null,
        time: filters.time ?? 'all',
        sort: filters.sort ?? 'recent',
        offset: filters.cursor ? 0 : (filters.offset ?? 0),
        cursor: filters.cursor ?? null,
      }),
      ttlMs: 20_000,
      loader: async () => {
    const sort = filters.sort ?? 'recent'
    const cursor = decodeWallCursor(filters.cursor, sort)
    const offset = cursor ? 0 : (filters.offset ?? 0)
    const term = filters.search?.trim()
      ? `%${filters.search.trim().replace(/[%_\\]/g, '\\$&')}%`
      : null

    // ── Combined index: individual public nods + public group nods ──────────
    const rcIndex = reactionCountSubquery()

    const individualTime = timeFilterCondition(filters.time)
    const individualConditions = [
      eq(nods.status, 'published'),
      isNull(nods.deletedAt),
      isNull(nods.workspaceId),
      eq(nods.hiddenFromWall, false),
      eq(nods.nodType, 'individual'),
      ...(individualTime ? [individualTime] : []),
    ]
    if (term) {
      individualConditions.push(
        or(
          ilike(nods.summary, term),
          sql`EXISTS (SELECT 1 FROM nod_recipients r WHERE r.nod_id = ${nods.id} AND r.recipient_name ILIKE ${term})`,
          sql`EXISTS (SELECT 1 FROM users u WHERE u.id = ${nods.senderId} AND u.name ILIKE ${term})`,
        )!,
      )
    }

    const individualIndex = db
      .select({
        id: nods.id,
        kind: sql<'individual' | 'group'>`'individual'`.as('kind'),
        publishedAt: nods.publishedAt,
        featured: sql<boolean>`coalesce(${nods.featuredOnWall}, false)`.as('featured'),
        reactionCount: sql<number>`coalesce(${rcIndex.count}, 0)`.as('reactionCount'),
      })
      .from(nods)
      .leftJoin(rcIndex, eq(rcIndex.nodId, nods.id))
      .where(and(...individualConditions))

    const groupTime =
      filters.time === 'week'
        ? gte(groupNods.publishedAt, sql`now() - interval '7 days'`)
        : filters.time === 'month'
          ? gte(groupNods.publishedAt, sql`now() - interval '30 days'`)
          : undefined
    const groupConditions = [
      eq(groupNods.status, 'published'),
      isNull(groupNods.workspaceId),
      ...(groupTime ? [groupTime] : []),
    ]
    if (term) {
      groupConditions.push(
        or(
          ilike(groupNods.title, term),
          sql`EXISTS (SELECT 1 FROM nod_recipients r WHERE r.group_nod_id = ${groupNods.id} AND r.recipient_name ILIKE ${term})`,
        )!,
      )
    }

    const groupIndex = db
      .select({
        id: groupNods.id,
        kind: sql<'individual' | 'group'>`'group'`.as('kind'),
        publishedAt: groupNods.publishedAt,
        featured: sql<boolean>`false`.as('featured'),
        reactionCount: sql<number>`(
          SELECT count(*)::int FROM group_nod_reactions
          WHERE group_nod_reactions.group_nod_id = ${groupNods.id}
        )`.as('reactionCount'),
      })
      .from(groupNods)
      .where(and(...groupConditions))

    const combined = unionAll(individualIndex, groupIndex).as('wall_index')

    let indexQuery = db.select().from(combined).$dynamic()
    if (cursor) {
      const cursorDate = cursor.publishedAt ? new Date(cursor.publishedAt) : null
      const samePublishedAt = cursorDate
        ? eq(combined.publishedAt, cursorDate)
        : isNull(combined.publishedAt)
      const afterCursor =
        sort === 'featured'
          ? or(
              lt(combined.featured, cursor.featured),
              and(
                eq(combined.featured, cursor.featured),
                lt(combined.reactionCount, cursor.reactionCount),
              ),
              and(
                eq(combined.featured, cursor.featured),
                eq(combined.reactionCount, cursor.reactionCount),
                cursorDate
                  ? or(
                      lt(combined.publishedAt, cursorDate),
                      and(samePublishedAt, lt(combined.id, cursor.id)),
                    )
                  : lt(combined.id, cursor.id),
              ),
            )
          : sort === 'popular'
            ? or(
                lt(combined.reactionCount, cursor.reactionCount),
                and(
                  eq(combined.reactionCount, cursor.reactionCount),
                  cursorDate
                    ? or(
                        lt(combined.publishedAt, cursorDate),
                        and(samePublishedAt, lt(combined.id, cursor.id)),
                      )
                    : lt(combined.id, cursor.id),
                ),
              )
            : cursorDate
              ? or(
                  lt(combined.publishedAt, cursorDate),
                  and(samePublishedAt, lt(combined.id, cursor.id)),
                )
              : lt(combined.id, cursor.id)
      indexQuery = indexQuery.where(afterCursor)
    }
    if (sort === 'featured') {
      indexQuery = indexQuery.orderBy(
        desc(combined.featured),
        desc(combined.reactionCount),
        desc(combined.publishedAt),
        desc(combined.id),
      )
    } else if (sort === 'popular') {
      indexQuery = indexQuery.orderBy(
        desc(combined.reactionCount),
        desc(combined.publishedAt),
        desc(combined.id),
      )
    } else {
      indexQuery = indexQuery.orderBy(desc(combined.publishedAt), desc(combined.id))
    }

    // The newest staff pick opens the plain "Most recent" wall, however long ago it was sent.
    const wantsLead = sort === 'recent' && !term && !individualTime && !cursor && offset === 0
    const [indexRows, leadRows] = await Promise.all([
      indexQuery.limit(PAGE_SIZE + 1).offset(offset),
      wantsLead
        ? db
            .select({ id: nods.id })
            .from(nods)
            .where(and(...individualConditions, eq(nods.featuredOnWall, true)))
            .orderBy(desc(nods.publishedAt), desc(nods.id))
            .limit(1)
        : [],
    ])
    const leadId = leadRows[0]?.id ?? null
    const hasMore = indexRows.length > PAGE_SIZE
    const page = indexRows.slice(0, PAGE_SIZE)
    const last = page.at(-1)
    const nextCursor = hasMore && last
      ? encodeWallCursor({
          sort,
          id: last.id,
          publishedAt: last.publishedAt?.toISOString() ?? null,
          reactionCount: Number(last.reactionCount) || 0,
          featured: Boolean(last.featured),
        })
      : null

    const individualIds = page.filter((r) => r.kind === 'individual').map((r) => r.id)
    if (leadId && !individualIds.includes(leadId)) individualIds.push(leadId)
    const groupIds = page.filter((r) => r.kind === 'group').map((r) => r.id)

    // ── Hydrate individual nods ─────────────────────────────────────────────
    type IndividualItem = {
      kind: 'individual'
      id: string
      slug: string | null
      messagePreview: string
      clampLines: number
      likelyClamped: boolean
      recipientName: string | null
      senderName: string | null
      backgroundColorHex: string | null
      backgroundFileUrl: string | null
      swatchPreviewUrl: string | null
      swatchColorHex: string | null
      font: { id: string; familyName: string; fileUrl: string } | null
      hasGiftCard: boolean
      reactionCount: number
      commentCount: number
      topEmojis: string[]
      featured: boolean
    }
    const individualMap = new Map<string, IndividualItem>()

    if (individualIds.length) {
      const rcDetail = reactionCountSubquery()
      const [rows, emojiRows] = await Promise.all([
        db
        .select({
          id: nods.id,
          slug: nods.slug,
          messageBody: nods.messageBody,
          featuredOnWall: nods.featuredOnWall,
          recipientName: nodRecipients.recipientName,
          senderName: users.name,
          sentAs: nods.senderName,
          senderDisplayName: users.displayName,
          backgroundColorHex: designAssets.colorHex,
          backgroundFileUrl: designAssets.fileUrl,
          swatchPreviewUrl: nodSwatches.previewUrl,
          swatchColorHex: nodSwatches.colorHex,
          fontId: fonts.id,
          fontFamilyName: fonts.familyName,
          fontFileUrl: fonts.fileUrl,
          hasGiftCard: sql<boolean>`EXISTS (
            SELECT 1 FROM gift_card_transactions
            WHERE gift_card_transactions.nod_id = ${nods.id}
          )`,
          reactionCount: sql<number>`coalesce(${rcDetail.count}, 0)`,
          commentCount: sql<number>`(
            SELECT count(*)::int FROM nod_responses
            WHERE nod_responses.nod_id = ${nods.id}
          )`,
        })
        .from(nods)
        .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
        .leftJoin(users, eq(users.id, nods.senderId))
        .leftJoin(
          designAssets,
          eq(designAssets.id, sql`(${nods.customization}->>'backgroundId')::uuid`),
        )
        .leftJoin(
          nodSwatches,
          eq(nodSwatches.id, sql`(${nods.customization}->>'swatchId')::uuid`),
        )
        .leftJoin(
          fonts,
          eq(fonts.id, sql`(${nods.customization}->>'fontId')::uuid`),
        )
        .leftJoin(rcDetail, eq(rcDetail.nodId, nods.id))
        .where(inArray(nods.id, individualIds)),
        db
          .select({ id: nodReactions.nodId, emoji: nodReactions.emoji, count: count() })
          .from(nodReactions)
          .where(inArray(nodReactions.nodId, individualIds))
          .groupBy(nodReactions.nodId, nodReactions.emoji),
      ])
      const topEmojis = topEmojisById(emojiRows)

      for (const row of rows) {
        const preview = normalizeAndPreview(row.messageBody)
        const featured = row.featuredOnWall ?? false
        const reactionCount = Number(row.reactionCount) || 0
        const clampLines = clampLinesFromId(row.id, featured, reactionCount)
        individualMap.set(row.id, {
          kind: 'individual',
          id: row.id,
          slug: row.slug,
          messagePreview: preview.text,
          clampLines,
          likelyClamped:
            preview.truncated ||
            preview.normalizedLength > clampLines * AVG_CHARS_PER_LINE,
          recipientName: row.recipientName ?? null,
          senderName: row.senderDisplayName || row.senderName || row.sentAs || null,
          backgroundColorHex: row.backgroundColorHex ?? null,
          backgroundFileUrl: row.backgroundFileUrl ?? null,
          swatchPreviewUrl: row.swatchPreviewUrl ?? null,
          swatchColorHex: row.swatchColorHex ?? null,
          font:
            row.fontId && row.fontFamilyName && row.fontFileUrl
              ? { id: row.fontId, familyName: row.fontFamilyName, fileUrl: row.fontFileUrl }
              : null,
          hasGiftCard: row.hasGiftCard ?? false,
          reactionCount,
          commentCount: Number(row.commentCount) || 0,
          topEmojis: topEmojis.get(row.id) ?? [],
          featured,
        })
      }
    }

    // ── Hydrate group nods ──────────────────────────────────────────────────
    type GroupItem = {
      kind: 'group'
      id: string
      publicCode: string | null
      title: string | null
      recipientName: string | null
      contributorCount: number
      contributors: { name: string; photoUrl: string | null }[]
      hasGift: boolean
      publishedAt: Date | null
      occasion: string | null
      cover: GroupCoverData | null
      reactionCount: number
      commentCount: number
      topEmojis: string[]
    }
    const groupMap = new Map<string, GroupItem>()

    if (groupIds.length) {
      const [groupRows, recipientRows, contributorRows, groupEmojiRows, groupCommentRows] = await Promise.all([
        db
          .select({
            id: groupNods.id,
            publicCode: groupNods.publicCode,
            title: groupNods.title,
            publishedAt: groupNods.publishedAt,
            giftMode: groupNods.giftMode,
            occasion: groupNods.occasion,
            coverDesignId: groupNods.coverDesignId,
            coverAccent: groupNods.coverAccent,
            coverFontId: groupNods.coverFontId,
            coverPhotoUrl: groupNods.coverPhotoUrl,
          })
          .from(groupNods)
          .where(inArray(groupNods.id, groupIds)),
        db
          .select({
            groupNodId: nodRecipients.groupNodId,
            recipientName: nodRecipients.recipientName,
          })
          .from(nodRecipients)
          .where(inArray(nodRecipients.groupNodId, groupIds)),
        db
          .select({
            groupNodId: groupNodContributors.groupNodId,
            contributorName: groupNodContributors.contributorName,
            photoUrl: groupNodContributors.photoUrl,
            isAnonymous: groupNodContributors.isAnonymous,
          })
          .from(groupNodContributors)
          .where(
            and(
              inArray(groupNodContributors.groupNodId, groupIds),
              eq(groupNodContributors.isApproved, true),
              // People who were only invited haven't agreed to be shown.
              isNotNull(groupNodContributors.nodId),
            ),
          )
          .orderBy(asc(groupNodContributors.displayOrder)),
        db
          .select({ id: groupNodReactions.groupNodId, emoji: groupNodReactions.emoji, count: count() })
          .from(groupNodReactions)
          .where(inArray(groupNodReactions.groupNodId, groupIds))
          .groupBy(groupNodReactions.groupNodId, groupNodReactions.emoji),
        db
          .select({ id: groupNodResponses.groupNodId, count: count() })
          .from(groupNodResponses)
          .where(inArray(groupNodResponses.groupNodId, groupIds))
          .groupBy(groupNodResponses.groupNodId),
      ])
      const groupTopEmojis = topEmojisById(groupEmojiRows)
      const groupReactionTotals = new Map<string, number>()
      for (const r of groupEmojiRows) {
        groupReactionTotals.set(r.id, (groupReactionTotals.get(r.id) ?? 0) + Number(r.count))
      }
      const groupCommentCounts = new Map(groupCommentRows.map((r) => [r.id, Number(r.count)]))
      const covers = await resolveGroupCovers(groupRows)

      const recipientByGroup = new Map<string, string>()
      for (const r of recipientRows) {
        if (r.groupNodId && !recipientByGroup.has(r.groupNodId)) {
          recipientByGroup.set(r.groupNodId, r.recipientName)
        }
      }

      const contributorsByGroup = new Map<
        string,
        { contributors: { name: string; photoUrl: string | null }[]; count: number }
      >()
      for (const c of contributorRows) {
        if (!c.groupNodId) continue
        const entry = contributorsByGroup.get(c.groupNodId) ?? {
          contributors: [],
          count: 0,
        }
        entry.count += 1
        // Counted, but only named if they chose to be.
        if (!c.isAnonymous && entry.contributors.length < 4) {
          entry.contributors.push({ name: c.contributorName, photoUrl: c.photoUrl ?? null })
        }
        contributorsByGroup.set(c.groupNodId, entry)
      }

      for (const g of groupRows) {
        const entry = contributorsByGroup.get(g.id) ?? { contributors: [], count: 0 }
        groupMap.set(g.id, {
          kind: 'group',
          id: g.id,
          publicCode: g.publicCode,
          title: g.title ?? null,
          recipientName: recipientByGroup.get(g.id) ?? null,
          contributorCount: entry.count,
          contributors: entry.contributors,
          hasGift: g.giftMode != null && g.giftMode !== 'none',
          publishedAt: g.publishedAt,
          occasion: g.occasion ?? null,
          cover: covers.get(g.id) ?? null,
          reactionCount: groupReactionTotals.get(g.id) ?? 0,
          commentCount: groupCommentCounts.get(g.id) ?? 0,
          topEmojis: groupTopEmojis.get(g.id) ?? [],
        })
      }
    }

    const items = page
      .map((r) =>
        r.kind === 'individual' ? individualMap.get(r.id) : groupMap.get(r.id),
      )
      .filter((item): item is IndividualItem | GroupItem => item != null)

    return {
      /** Also in `items` if it is recent enough; the page shows it once. */
      lead: (leadId && individualMap.get(leadId)) || null,
      items,
      hasMore,
      nextOffset: hasMore ? offset + PAGE_SIZE : null,
      nextCursor,
    }
      },
    })
  })
