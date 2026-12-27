import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and, count } from 'drizzle-orm'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { nodReactions, nodResponses, users, nods, nodRecipients, workspaceMembers } from './db/schema'
import { checkAndAwardBadges } from './workspace-badges.functions'
import { canModerateComments } from './comment-moderation'
import { findViewableNod } from './services/nod-access'
import { commenterName, currentVisitor, guestKeySchema, guestNameSchema, isOwnRow, limitGuest, type Visitor } from './visitor'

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
  /** Left without an account, so the name is only what they typed. */
  isGuest: boolean
  /** This user or guest wrote it. */
  isMine: boolean
  /** They wrote it, or the nod is from or for them. */
  canDelete: boolean
  /** The commenter is the person the nod was for. */
  isRecipient: boolean
  responseBody: string
  createdAt: Date | null
}

/** Whoever may see a nod can join in, guests included. */
async function assertCanInteract(who: Visitor, nodId: string) {
  if (!(await findViewableNod(nodId, who.userId))) throw new Error('Nod not found')
}

const interactionsSchema = z.object({ nodId: z.uuid(), guestKey: guestKeySchema.optional() })

export const getNodInteractions = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => interactionsSchema.parse(data))
  .handler(async ({ data: { nodId, guestKey } }) => {
    const { ok } = await rateLimitByHeaders(getRequestHeaders(), { name: 'public-interactions', limit: 60, windowMs: 60_000 })
    if (!ok) throw new Error('Too many requests')

    const who = await currentVisitor(guestKey).catch(() => null)
    const userId = who?.userId ?? null
    if (!(await findViewableNod(nodId, userId))) {
      return { reactions: [] as ReactionSummary[], responses: [] as NodResponse[], currentUserId: userId, canInteract: false }
    }

    const rawReactions = await db
      .select({
        emoji: nodReactions.emoji,
        count: count(),
      })
      .from(nodReactions)
      .where(eq(nodReactions.nodId, nodId))
      .groupBy(nodReactions.emoji)

    let userEmojis: string[] = []
    if (who) {
      const userReactions = await db
        .select({ emoji: nodReactions.emoji })
        .from(nodReactions)
        .where(
          and(
            eq(nodReactions.nodId, nodId),
            who.userId !== null ? eq(nodReactions.userId, who.userId) : eq(nodReactions.guestKey, who.guestKey),
          ),
        )
      userEmojis = userReactions.map((r) => r.emoji)
    }

    const reactions: ReactionSummary[] = rawReactions.map((r) => ({
      emoji: r.emoji,
      count: Number(r.count),
      userReacted: userEmojis.includes(r.emoji),
    }))

    const [rows, recipientRows, canModerate] = await Promise.all([
      db
        .select({
          id: nodResponses.id,
          userId: nodResponses.userId,
          userName: users.name,
          userImage: users.image,
          guestKey: nodResponses.guestKey,
          guestName: nodResponses.guestName,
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
      userId ? canModerateComments({ nodId }) : false,
    ])

    const recipientIds = new Set(recipientRows.map((r) => r.claimedByUserId).filter(Boolean))
    const responses: NodResponse[] = rows.map(({ guestKey: key, guestName, ...r }) => ({
      ...r,
      userName: commenterName({ userName: r.userName, guestName, guestKey: key }),
      isGuest: !!key,
      isMine: isOwnRow(who, { userId: r.userId, guestKey: key }),
      canDelete: canModerate || isOwnRow(who, { userId: r.userId, guestKey: key }),
      isRecipient: !!r.userId && recipientIds.has(r.userId),
    }))

    return { reactions, responses, currentUserId: userId, canInteract: true }
  })

const toggleReactionSchema = z.object({
  nodId: z.uuid(),
  guestKey: guestKeySchema.optional(),
  emoji: z.string().max(10),
})

export const toggleReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => toggleReactionSchema.parse(data))
  .handler(async ({ data }) => {
    const who = await currentVisitor(data.guestKey)
    const userId = who.userId

    if (!ALLOWED_EMOJIS.includes(data.emoji as (typeof ALLOWED_EMOJIS)[number])) {
      throw new Error('Invalid emoji')
    }
    await limitGuest(who, 'react')
    await assertCanInteract(who, data.nodId)

    const [existing] = await db
      .select({ id: nodReactions.id })
      .from(nodReactions)
      .where(
        and(
          eq(nodReactions.nodId, data.nodId),
          who.userId !== null ? eq(nodReactions.userId, who.userId) : eq(nodReactions.guestKey, who.guestKey),
          eq(nodReactions.emoji, data.emoji),
        ),
      )

    if (existing) {
      await db.delete(nodReactions).where(eq(nodReactions.id, existing.id))
      return { action: 'removed' as const }
    }

    await db
      .insert(nodReactions)
      .values({ nodId: data.nodId, userId, guestKey: who.guestKey, emoji: data.emoji })
      .onConflictDoNothing()
    if (!userId) return { action: 'added' as const }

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
  responseBody: z.string().trim().min(1).max(2000),
  guestKey: guestKeySchema.optional(),
  guestName: guestNameSchema.optional(),
})

export const addNodResponse = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addResponseSchema.parse(data))
  .handler(async ({ data }) => {
    const who = await currentVisitor(data.guestKey)
    const userId = who.userId
    await limitGuest(who, 'comment')
    await assertCanInteract(who, data.nodId)

    const [response] = await db
      .insert(nodResponses)
      .values({
        nodId: data.nodId,
        userId,
        guestKey: who.guestKey,
        guestName: userId ? null : data.guestName || null,
        responseBody: data.responseBody,
      })
      .returning({ id: nodResponses.id })
    if (!userId) return { responseId: response!.id }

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

const deleteResponseSchema = z.object({ responseId: z.uuid(), guestKey: guestKeySchema.optional() })

export const deleteNodResponse = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteResponseSchema.parse(data))
  .handler(async ({ data: { responseId, guestKey } }) => {
    const who = await currentVisitor(guestKey)

    const [response] = await db
      .select({ nodId: nodResponses.nodId, userId: nodResponses.userId, guestKey: nodResponses.guestKey })
      .from(nodResponses)
      .where(eq(nodResponses.id, responseId))

    if (!response) throw new Error('Response not found')
    if (!isOwnRow(who, response) && !(await canModerateComments({ nodId: response.nodId }))) {
      throw new Error('Not your response')
    }

    await db.delete(nodResponses).where(eq(nodResponses.id, responseId))
    return { deleted: true }
  })
