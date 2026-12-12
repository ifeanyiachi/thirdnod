import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, count, eq } from 'drizzle-orm'
import { ensureSession, getSession } from './auth.functions'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { groupNodReactions, groupNodResponses, groupNods, nodRecipients, users } from './db/schema'
import { ALLOWED_EMOJIS, type NodResponse, type ReactionSummary } from './reactions.functions'

/** Reactions and comments only exist on a group card once it is published. */
async function assertPublished(groupId: string) {
  const [group] = await db
    .select({ id: groupNods.id })
    .from(groupNods)
    .where(and(eq(groupNods.id, groupId), eq(groupNods.status, 'published')))
  if (!group) throw new Error('Group card not found')
}

export const getGroupNodInteractions = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const { ok } = await rateLimitByHeaders(getRequestHeaders(), { name: 'public-interactions', limit: 60, windowMs: 60_000 })
    if (!ok) throw new Error('Too many requests')

    const session = await getSession()
    const userId = session?.user.id ?? null

    const [rawReactions, userReactions, rows, recipientRows] = await Promise.all([
      db
        .select({ emoji: groupNodReactions.emoji, count: count() })
        .from(groupNodReactions)
        .where(eq(groupNodReactions.groupNodId, groupId))
        .groupBy(groupNodReactions.emoji),
      userId
        ? db
            .select({ emoji: groupNodReactions.emoji })
            .from(groupNodReactions)
            .where(and(eq(groupNodReactions.groupNodId, groupId), eq(groupNodReactions.userId, userId)))
        : [],
      db
        .select({
          id: groupNodResponses.id,
          userId: groupNodResponses.userId,
          userName: users.name,
          userImage: users.image,
          responseBody: groupNodResponses.responseBody,
          createdAt: groupNodResponses.createdAt,
        })
        .from(groupNodResponses)
        .leftJoin(users, eq(users.id, groupNodResponses.userId))
        .where(eq(groupNodResponses.groupNodId, groupId))
        .orderBy(groupNodResponses.createdAt),
      db
        .select({ claimedByUserId: nodRecipients.claimedByUserId })
        .from(nodRecipients)
        .where(eq(nodRecipients.groupNodId, groupId)),
    ])

    const mine = new Set(userReactions.map((r) => r.emoji))
    const reactions: ReactionSummary[] = rawReactions.map((r) => ({
      emoji: r.emoji,
      count: Number(r.count),
      userReacted: mine.has(r.emoji),
    }))

    const recipientIds = new Set(recipientRows.map((r) => r.claimedByUserId).filter(Boolean))
    const responses: NodResponse[] = rows.map((r) => ({
      ...r,
      isRecipient: !!r.userId && recipientIds.has(r.userId),
    }))

    return { reactions, responses, currentUserId: userId }
  })

const toggleSchema = z.object({
  groupId: z.uuid(),
  emoji: z.string().max(10),
})

export const toggleGroupNodReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => toggleSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    if (!ALLOWED_EMOJIS.includes(data.emoji as (typeof ALLOWED_EMOJIS)[number])) {
      throw new Error('Invalid emoji')
    }
    await assertPublished(data.groupId)

    const [existing] = await db
      .select({ id: groupNodReactions.id })
      .from(groupNodReactions)
      .where(
        and(
          eq(groupNodReactions.groupNodId, data.groupId),
          eq(groupNodReactions.userId, userId),
          eq(groupNodReactions.emoji, data.emoji),
        ),
      )

    if (existing) {
      await db.delete(groupNodReactions).where(eq(groupNodReactions.id, existing.id))
      return { action: 'removed' as const }
    }

    await db
      .insert(groupNodReactions)
      .values({ groupNodId: data.groupId, userId, emoji: data.emoji })
      .onConflictDoNothing()
    return { action: 'added' as const }
  })

const addResponseSchema = z.object({
  groupId: z.uuid(),
  responseBody: z.string().min(1).max(2000),
})

export const addGroupNodResponse = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addResponseSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    await assertPublished(data.groupId)

    const [response] = await db
      .insert(groupNodResponses)
      .values({ groupNodId: data.groupId, userId: session.user.id, responseBody: data.responseBody })
      .returning({ id: groupNodResponses.id })

    return { responseId: response!.id }
  })

export const deleteGroupNodResponse = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: responseId }) => {
    const session = await ensureSession()

    const [response] = await db
      .select({ userId: groupNodResponses.userId })
      .from(groupNodResponses)
      .where(eq(groupNodResponses.id, responseId))

    if (!response) throw new Error('Response not found')
    if (response.userId !== session.user.id) throw new Error('Not your response')

    await db.delete(groupNodResponses).where(eq(groupNodResponses.id, responseId))
    return { deleted: true }
  })
