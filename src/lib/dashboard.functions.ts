import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, ne, and, or, desc, count, sql, isNull, isNotNull } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { readNodCustomization } from './nod.types'
import { db } from './db'
import { summarize } from './utils'
import {
  nods,
  nodRecipients,
  giftCardTransactions,
  users,
} from './db/schema'

export const getUserUsername = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: userId }) => {
    const session = await ensureSession()
    if (session.user.id !== userId) throw new Error('Forbidden')

    const [row] = await db
      .select({ username: users.username })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    return row?.username ?? null
  })

export const getDashboardData = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const userId = session.user.id
    const userEmail = session.user.email

    const [stats, sentNods, drafts, receivedNods, archivedNods] = await Promise.all([
      getStats(userId),
      getSentNods(userId),
      getDrafts(userId),
      getReceivedNods(userId, userEmail),
      getArchivedNods(userId),
    ])

    return { stats, sentNods, drafts, receivedNods, archivedNods }
  },
)

async function getStats(userId: string) {
  const [[sentResult], [receivedResult], [giftCardsResult]] =
    await Promise.all([
      db
        .select({ value: count() })
        .from(nods)
        .where(
          and(
            eq(nods.senderId, userId),
            ne(nods.status, 'draft'),
            isNull(nods.deletedAt),
            isNull(nods.workspaceId),
          ),
        ),
      db
        .select({ value: count() })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nodRecipients.claimedByUserId, userId),
            eq(nods.status, 'published'),
            isNull(nods.workspaceId),
          ),
        ),
      db
        .select({ value: count() })
        .from(giftCardTransactions)
        .where(eq(giftCardTransactions.buyerId, userId)),
    ])

  return {
    nodsSent: sentResult?.value ?? 0,
    nodsReceived: receivedResult?.value ?? 0,
    giftCardsSent: giftCardsResult?.value ?? 0,
  }
}

async function getSentNods(userId: string) {
  const rows = await db
    .select({
      id: nods.id,
      slug: nods.slug,
      status: nods.status,
      summary: nods.summary,
      messageBody: nods.messageBody,
      customization: nods.customization,
      audioUrl: nods.audioUrl,
      publishedAt: nods.publishedAt,
      createdAt: nods.createdAt,
      recipientName: nodRecipients.recipientName,
      hasGiftCard: sql<boolean>`EXISTS (
        SELECT 1 FROM gift_card_transactions
        WHERE gift_card_transactions.nod_id = ${nods.id}
      )`,
      reactionCount: sql<number>`(
        SELECT count(*) FROM nod_reactions
        WHERE nod_reactions.nod_id = ${nods.id}
      )`.mapWith(Number),
      responseCount: sql<number>`(
        SELECT count(*) FROM nod_responses
        WHERE nod_responses.nod_id = ${nods.id}
      )`.mapWith(Number),
    })
    .from(nods)
    .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
    .where(
      and(
        eq(nods.senderId, userId),
        ne(nods.status, 'draft'),
        isNull(nods.deletedAt),
        isNull(nods.workspaceId),
        isNull(nods.archivedAt),
      ),
    )
    .orderBy(desc(nods.createdAt))
    .limit(20)

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    recipientName: r.recipientName ?? 'Someone special',
    summary: summarize(r.summary, r.messageBody),
    status: r.status,
    hasGiftCard: r.hasGiftCard,
    hasAudio: !!r.audioUrl,
    customization: readNodCustomization(r.customization),
    reactionCount: r.reactionCount,
    responseCount: r.responseCount,
    date: r.publishedAt ?? r.createdAt,
  }))
}

async function getDrafts(userId: string) {
  const rows = await db
    .select({
      id: nods.id,
      summary: nods.summary,
      messageBody: nods.messageBody,
      customization: nods.customization,
      audioUrl: nods.audioUrl,
      updatedAt: nods.updatedAt,
      recipientName: nodRecipients.recipientName,
    })
    .from(nods)
    .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
    .where(
      and(
        eq(nods.senderId, userId),
        eq(nods.status, 'draft'),
        isNull(nods.deletedAt),
        isNull(nods.workspaceId),
      ),
    )
    .orderBy(desc(nods.updatedAt))
    .limit(10)

  return rows.map((r) => ({
    id: r.id,
    recipientName: r.recipientName ?? 'Untitled draft',
    summary: summarize(r.summary, r.messageBody),
    hasAudio: !!r.audioUrl,
    customization: readNodCustomization(r.customization),
    updatedAt: r.updatedAt,
  }))
}

async function getReceivedNods(userId: string, userEmail: string) {
  const rows = await db
    .select({
      id: nodRecipients.id,
      nodId: nodRecipients.nodId,
      senderName: sql<string>`coalesce(${users.name}, ${nods.senderName}, 'Someone')`,
      summary: nods.summary,
      messageBody: nods.messageBody,
      customization: nods.customization,
      audioUrl: nods.audioUrl,
      publishedAt: nods.publishedAt,
      slug: nods.slug,
      reactionCount: sql<number>`(
        SELECT count(*) FROM nod_reactions
        WHERE nod_reactions.nod_id = ${nods.id}
      )`.mapWith(Number),
      responseCount: sql<number>`(
        SELECT count(*) FROM nod_responses
        WHERE nod_responses.nod_id = ${nods.id}
      )`.mapWith(Number),
    })
    .from(nodRecipients)
    .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
    .leftJoin(users, eq(users.id, nods.senderId))
    .where(
      and(
        or(
          eq(nodRecipients.claimedByUserId, userId),
          eq(nodRecipients.recipientUserId, userId),
          eq(nodRecipients.email, userEmail),
        ),
        eq(nods.status, 'published'),
        isNull(nods.deletedAt),
        isNull(nods.workspaceId),
        isNull(nods.archivedAt),
      ),
    )
    .orderBy(desc(nods.publishedAt))
    .limit(20)

  return rows.map((r) => ({
    id: r.id,
    nodId: r.nodId,
    slug: r.slug,
    senderName: r.senderName,
    summary: summarize(r.summary, r.messageBody),
    hasAudio: !!r.audioUrl,
    customization: readNodCustomization(r.customization),
    publishedAt: r.publishedAt,
    reactionCount: r.reactionCount,
    responseCount: r.responseCount,
  }))
}

async function getArchivedNods(userId: string) {
  const rows = await db
    .select({
      id: nods.id,
      slug: nods.slug,
      status: nods.status,
      summary: nods.summary,
      messageBody: nods.messageBody,
      customization: nods.customization,
      audioUrl: nods.audioUrl,
      publishedAt: nods.publishedAt,
      archivedAt: nods.archivedAt,
      recipientName: nodRecipients.recipientName,
      hasGiftCard: sql<boolean>`EXISTS (
        SELECT 1 FROM gift_card_transactions
        WHERE gift_card_transactions.nod_id = ${nods.id}
      )`,
    })
    .from(nods)
    .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
    .where(
      and(
        eq(nods.senderId, userId),
        isNull(nods.deletedAt),
        isNull(nods.workspaceId),
        isNotNull(nods.archivedAt),
      ),
    )
    .orderBy(desc(nods.archivedAt))
    .limit(50)

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    recipientName: r.recipientName ?? 'Someone special',
    summary: summarize(r.summary, r.messageBody),
    status: r.status,
    hasGiftCard: r.hasGiftCard,
    hasAudio: !!r.audioUrl,
    customization: readNodCustomization(r.customization),
    date: r.publishedAt ?? r.archivedAt,
  }))
}
