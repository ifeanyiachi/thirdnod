import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and, count, inArray } from 'drizzle-orm'
import { ensureSession, getSession } from './auth.functions'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { nodReactions, nodResponses, users, nods, nodRecipients, workspaceMembers } from './db/schema'
import { checkAndAwardBadges } from './workspace-badges.functions'

export const ALLOWED_EMOJIS = ['❤️', '😊', '🎉', '👏', '🙏', '😍'] as const

export type ReactionSummary = {
  emoji: string
  count: number
  userReacted: boolean
}

export type NodResponse = {
  id: string
  userId: string | null
  userName: string | null
  userImage: string | null
  /** The commenter is the person the nod was for. */
  isRecipient: boolean
  responseBody: string
  createdAt: Date | null
}

export const getNodInteractions = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: nodId }) => {
    const { ok } = await rateLimitByHeaders(getRequestHeaders(), { name: 'public-interactions', limit: 60, windowMs: 60_000 })
    if (!ok) throw new Error('Too many requests')

    const session = await getSession()
    const userId = session?.user.id ?? null

    const rawReactions = await db
      .select({
        emoji: nodReactions.emoji,
        count: count(),
      })
      .from(nodReactions)
      .where(eq(nodReactions.nodId, nodId))
      .groupBy(nodReactions.emoji)

    let userEmojis: string[] = []
    if (userId) {
      const userReactions = await db
        .select({ emoji: nodReactions.emoji })
        .from(nodReactions)
        .where(
          and(eq(nodReactions.nodId, nodId), eq(nodReactions.userId, userId)),
        )
      userEmojis = userReactions.map((r) => r.emoji)
    }

    const reactions: ReactionSummary[] = rawReactions.map((r) => ({
      emoji: r.emoji,
      count: Number(r.count),
      userReacted: userEmojis.includes(r.emoji),
    }))

    const [rows, recipientRows] = await Promise.all([
      db
        .select({
          id: nodResponses.id,
          userId: nodResponses.userId,
          userName: users.name,
          userImage: users.image,
          responseBody: nodResponses.responseBody,
          createdAt: nodResponses.createdAt,
        })
        .from(nodResponses)
        .leftJoin(users, eq(users.id, nodResponses.userId))
        .where(eq(nodResponses.nodId, nodId))
        .orderBy(nodResponses.createdAt),
      db
        .select({ claimedByUserId: nodRecipients.claimedByUserId })
        .from(nodRecipients)
        .where(eq(nodRecipients.nodId, nodId)),
    ])

    const recipientIds = new Set(recipientRows.map((r) => r.claimedByUserId).filter(Boolean))
    const responses: NodResponse[] = rows.map((r) => ({
      ...r,
      isRecipient: !!r.userId && recipientIds.has(r.userId),
    }))

    return { reactions, responses, currentUserId: userId }
  })

const toggleReactionSchema = z.object({
  nodId: z.uuid(),
  emoji: z.string().max(10),
})

export const toggleReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => toggleReactionSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    if (!ALLOWED_EMOJIS.includes(data.emoji as (typeof ALLOWED_EMOJIS)[number])) {
      throw new Error('Invalid emoji')
    }

    const [existing] = await db
      .select({ id: nodReactions.id })
      .from(nodReactions)
      .where(
        and(
          eq(nodReactions.nodId, data.nodId),
          eq(nodReactions.userId, userId),
          eq(nodReactions.emoji, data.emoji),
        ),
      )

    if (existing) {
      await db.delete(nodReactions).where(eq(nodReactions.id, existing.id))
      return { action: 'removed' as const }
    }

    await db.insert(nodReactions).values({
      nodId: data.nodId,
      userId,
      emoji: data.emoji,
    })

    // Fire-and-forget: check badges + update lastActivityAt
    db.select({ workspaceId: nods.workspaceId })
      .from(nods)
      .where(eq(nods.id, data.nodId))
      .limit(1)
      .then(async ([nod]) => {
        if (!nod?.workspaceId) return
        await db.update(workspaceMembers)
          .set({ lastActivityAt: new Date() })
          .where(and(
            eq(workspaceMembers.userId, userId),
            eq(workspaceMembers.workspaceId, nod.workspaceId),
          ))
        const recipients = await db
          .select({ memberId: workspaceMembers.id })
          .from(nodRecipients)
          .innerJoin(workspaceMembers, and(
            eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
            eq(workspaceMembers.workspaceId, nod.workspaceId),
          ))
          .where(eq(nodRecipients.nodId, data.nodId))
        for (const r of recipients) {
          await checkAndAwardBadges(nod.workspaceId, r.memberId, ['reactions_received'])
        }
      })
      .catch(console.error)

    return { action: 'added' as const }
  })

const addResponseSchema = z.object({
  nodId: z.uuid(),
  responseBody: z.string().min(1).max(2000),
})

export const addNodResponse = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addResponseSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [response] = await db
      .insert(nodResponses)
      .values({
        nodId: data.nodId,
        userId,
        responseBody: data.responseBody,
      })
      .returning({ id: nodResponses.id })

    // Fire-and-forget: update lastActivityAt
    db.select({ workspaceId: nods.workspaceId })
      .from(nods)
      .where(eq(nods.id, data.nodId))
      .limit(1)
      .then(async ([nod]) => {
        if (!nod?.workspaceId) return
        await db.update(workspaceMembers)
          .set({ lastActivityAt: new Date() })
          .where(and(
            eq(workspaceMembers.userId, userId),
            eq(workspaceMembers.workspaceId, nod.workspaceId),
          ))
      })
      .catch(console.error)

    return { responseId: response!.id }
  })

export const deleteNodResponse = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: responseId }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [response] = await db
      .select({ userId: nodResponses.userId })
      .from(nodResponses)
      .where(eq(nodResponses.id, responseId))

    if (!response) throw new Error('Response not found')
    if (response.userId !== userId) throw new Error('Not your response')

    await db.delete(nodResponses).where(eq(nodResponses.id, responseId))
    return { deleted: true }
  })

const nodIdsSchema = z.array(z.uuid()).max(100)

export const getReactionCounts = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => nodIdsSchema.parse(data))
  .handler(async ({ data: nodIds }) => {
    if (nodIds.length === 0) return {}

    const rows = await db
      .select({
        nodId: nodReactions.nodId,
        count: count(),
      })
      .from(nodReactions)
      .where(inArray(nodReactions.nodId, nodIds))
      .groupBy(nodReactions.nodId)

    const result: Record<string, number> = {}
    for (const row of rows) {
      result[row.nodId] = Number(row.count)
    }
    return result
  })
