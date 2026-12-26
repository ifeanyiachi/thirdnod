import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, count, eq } from 'drizzle-orm'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { groupNodReactions, groupNodResponses, groupNods, nodRecipients, users } from './db/schema'
import { canModerateComments } from './comment-moderation'
import { commenterName, currentVisitor, guestKeySchema, guestNameSchema, isOwnRow, limitGuest, type Visitor } from './visitor'
import { ALLOWED_EMOJIS, type NodResponse, type ReactionSummary } from './reactions.functions'

/**
 * Reactions and comments only exist on a group card once it is published. Guests can join in on
 * personal ones; workspace cards stay with people who are signed in.
 */
async function canInteractWith(groupId: string, userId: string | null) {
  const [group] = await db
    .select({ workspaceId: groupNods.workspaceId })
    .from(groupNods)
    .where(and(eq(groupNods.id, groupId), eq(groupNods.status, 'published')))
  return !!group && (!!userId || !group.workspaceId)
}

async function assertCanInteract(who: Visitor, groupId: string) {
  if (!(await canInteractWith(groupId, who.userId))) throw new Error('Group card not found')
}

const interactionsSchema = z.object({ groupId: z.uuid(), guestKey: guestKeySchema.optional() })

export const getGroupNodInteractions = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => interactionsSchema.parse(data))
  .handler(async ({ data: { groupId, guestKey } }) => {
    const { ok } = await rateLimitByHeaders(getRequestHeaders(), { name: 'public-interactions', limit: 60, windowMs: 60_000 })
    if (!ok) throw new Error('Too many requests')

    const who = await currentVisitor(guestKey).catch(() => null)
    const userId = who?.userId ?? null

    const [rawReactions, userReactions, rows, recipientRows, canInteract, canModerate] = await Promise.all([
      db
        .select({ emoji: groupNodReactions.emoji, count: count() })
        .from(groupNodReactions)
        .where(eq(groupNodReactions.groupNodId, groupId))
        .groupBy(groupNodReactions.emoji),
      who
        ? db
            .select({ emoji: groupNodReactions.emoji })
            .from(groupNodReactions)
            .where(
              and(
                eq(groupNodReactions.groupNodId, groupId),
                who.userId !== null ? eq(groupNodReactions.userId, who.userId) : eq(groupNodReactions.guestKey, who.guestKey),
              ),
            )
        : [],
      db
        .select({
          id: groupNodResponses.id,
          userId: groupNodResponses.userId,
          userName: users.name,
          userImage: users.image,
          guestKey: groupNodResponses.guestKey,
          guestName: groupNodResponses.guestName,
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
      canInteractWith(groupId, userId),
      userId ? canModerateComments({ groupId }) : false,
    ])

    const mine = new Set(userReactions.map((r) => r.emoji))
    const reactions: ReactionSummary[] = rawReactions.map((r) => ({
      emoji: r.emoji,
      count: Number(r.count),
      userReacted: mine.has(r.emoji),
    }))

    const recipientIds = new Set(recipientRows.map((r) => r.claimedByUserId).filter(Boolean))
    const responses: NodResponse[] = rows.map(({ guestKey: key, guestName, ...r }) => ({
      ...r,
      userName: commenterName({ userName: r.userName, guestName, guestKey: key }),
      isGuest: !!key,
      isMine: isOwnRow(who, { userId: r.userId, guestKey: key }),
      canDelete: canModerate || isOwnRow(who, { userId: r.userId, guestKey: key }),
      isRecipient: !!r.userId && recipientIds.has(r.userId),
    }))

    return { reactions, responses, currentUserId: userId, canInteract }
  })

const toggleSchema = z.object({
  groupId: z.uuid(),
  emoji: z.string().max(10),
  guestKey: guestKeySchema.optional(),
})

export const toggleGroupNodReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => toggleSchema.parse(data))
  .handler(async ({ data }) => {
    const who = await currentVisitor(data.guestKey)

    if (!ALLOWED_EMOJIS.includes(data.emoji as (typeof ALLOWED_EMOJIS)[number])) {
      throw new Error('Invalid emoji')
    }
    await limitGuest(who, 'react')
    await assertCanInteract(who, data.groupId)

    const [existing] = await db
      .select({ id: groupNodReactions.id })
      .from(groupNodReactions)
      .where(
        and(
          eq(groupNodReactions.groupNodId, data.groupId),
          who.userId !== null ? eq(groupNodReactions.userId, who.userId) : eq(groupNodReactions.guestKey, who.guestKey),
          eq(groupNodReactions.emoji, data.emoji),
        ),
      )

    if (existing) {
      await db.delete(groupNodReactions).where(eq(groupNodReactions.id, existing.id))
      return { action: 'removed' as const }
    }

    await db
      .insert(groupNodReactions)
      .values({ groupNodId: data.groupId, userId: who.userId, guestKey: who.guestKey, emoji: data.emoji })
      .onConflictDoNothing()
    return { action: 'added' as const }
  })

const addResponseSchema = z.object({
  groupId: z.uuid(),
  responseBody: z.string().trim().min(1).max(2000),
  guestKey: guestKeySchema.optional(),
  guestName: guestNameSchema.optional(),
})

export const addGroupNodResponse = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addResponseSchema.parse(data))
  .handler(async ({ data }) => {
    const who = await currentVisitor(data.guestKey)
    await limitGuest(who, 'comment')
    await assertCanInteract(who, data.groupId)

    const [response] = await db
      .insert(groupNodResponses)
      .values({
        groupNodId: data.groupId,
        userId: who.userId,
        guestKey: who.guestKey,
        guestName: who.userId ? null : data.guestName || null,
        responseBody: data.responseBody,
      })
      .returning({ id: groupNodResponses.id })

    return { responseId: response!.id }
  })

const deleteResponseSchema = z.object({ responseId: z.uuid(), guestKey: guestKeySchema.optional() })

export const deleteGroupNodResponse = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteResponseSchema.parse(data))
  .handler(async ({ data: { responseId, guestKey } }) => {
    const who = await currentVisitor(guestKey)

    const [response] = await db
      .select({ groupNodId: groupNodResponses.groupNodId, userId: groupNodResponses.userId, guestKey: groupNodResponses.guestKey })
      .from(groupNodResponses)
      .where(eq(groupNodResponses.id, responseId))

    if (!response) throw new Error('Response not found')
    if (!isOwnRow(who, response) && !(await canModerateComments({ groupId: response.groupNodId }))) {
      throw new Error('Not your response')
    }

    await db.delete(groupNodResponses).where(eq(groupNodResponses.id, responseId))
    return { deleted: true }
  })
