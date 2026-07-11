import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and, desc, isNull, or, sql } from 'drizzle-orm'
import { getSession } from './auth.functions'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { summarize } from './utils'
import {
  users,
  nods,
  nodRecipients,
  userProfileSettings,
} from './db/schema'

const NODS_LIMIT = 20

export const getPublicProfile = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.string().parse(data))
  .handler(async ({ data: username }) => {
    const { ok } = rateLimitByHeaders(getRequestHeaders(), { name: 'public-profile', limit: 60, windowMs: 60_000 })
    if (!ok) throw new Error('Too many requests')

    const [user] = await db
      .select({
        id: users.id,
        name: users.name,
        displayName: users.displayName,
        username: users.username,
        bio: users.bio,
        image: users.image,
        email: users.email,
        countryCode: users.countryCode,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(
        and(
          eq(users.username, username.toLowerCase()),
          eq(users.status, 'active'),
          isNull(users.deletedAt),
        ),
      )
      .limit(1)

    if (!user) return null

    const [privacy] = await db
      .select()
      .from(userProfileSettings)
      .where(eq(userProfileSettings.userId, user.id))
      .limit(1)

    const settings = {
      profileVisibility: privacy?.profileVisibility ?? 'public',
      receivedNodsVisibility: privacy?.receivedNodsVisibility ?? 'public',
      sentNodsVisibility: privacy?.sentNodsVisibility ?? 'public',
      sendMeNodEnabled: privacy?.sendMeNodEnabled ?? true,
    }

    const session = await getSession()
    const isOwner = session?.user.id === user.id

    if (settings.profileVisibility === 'private' && !isOwner) {
      return {
        profile: {
          displayName: user.displayName || user.name,
          username: user.username,
          image: user.image,
        },
        private: true as const,
        isOwner: false,
        sendMeNodEnabled: false,
        receivedNods: null,
        sentNods: null,
      }
    }

    const profile = {
      displayName: user.displayName || user.name,
      username: user.username,
      bio: user.bio,
      image: user.image,
      countryCode: user.countryCode,
      createdAt: user.createdAt,
    }

    const showReceived =
      isOwner || settings.receivedNodsVisibility === 'public'
    const showSent = isOwner || settings.sentNodsVisibility === 'public'

    const [receivedNods, sentNods] = await Promise.all([
      showReceived ? getProfileReceivedNods(user.id, user.email) : null,
      showSent ? getProfileSentNods(user.id) : null,
    ])

    return {
      profile,
      private: false as const,
      isOwner,
      sendMeNodEnabled: settings.sendMeNodEnabled,
      receivedNods,
      sentNods,
    }
  })

async function getProfileReceivedNods(userId: string, userEmail: string) {
  const rows = await db
    .select({
      id: nods.id,
      slug: nods.slug,
      summary: nods.summary,
      messageBody: nods.messageBody,
      publishedAt: nods.publishedAt,
      senderName: users.name,
      senderDisplayName: users.displayName,
      reactionCount: sql<number>`(
        SELECT count(*) FROM nod_reactions
        WHERE nod_reactions.nod_id = ${nods.id}
      )`.mapWith(Number),
    })
    .from(nodRecipients)
    .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
    .innerJoin(users, eq(users.id, nods.senderId))
    .where(
      and(
        or(
          eq(nodRecipients.claimedByUserId, userId),
          eq(nodRecipients.email, userEmail),
        ),
        eq(nods.status, 'published'),
        isNull(nods.deletedAt),
        eq(nods.hiddenFromWall, false),
      ),
    )
    .orderBy(desc(nods.publishedAt))
    .limit(NODS_LIMIT)

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    summary: summarize(r.summary, r.messageBody, 100),
    publishedAt: r.publishedAt,
    senderName: r.senderDisplayName || r.senderName,
    reactionCount: r.reactionCount,
  }))
}

async function getProfileSentNods(userId: string) {
  const rows = await db
    .select({
      id: nods.id,
      slug: nods.slug,
      summary: nods.summary,
      messageBody: nods.messageBody,
      publishedAt: nods.publishedAt,
      recipientName: nodRecipients.recipientName,
      reactionCount: sql<number>`(
        SELECT count(*) FROM nod_reactions
        WHERE nod_reactions.nod_id = ${nods.id}
      )`.mapWith(Number),
    })
    .from(nods)
    .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
    .where(
      and(
        eq(nods.senderId, userId),
        eq(nods.status, 'published'),
        isNull(nods.deletedAt),
        eq(nods.hiddenFromWall, false),
      ),
    )
    .orderBy(desc(nods.publishedAt))
    .limit(NODS_LIMIT)

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    summary: summarize(r.summary, r.messageBody, 100),
    publishedAt: r.publishedAt,
    recipientName: r.recipientName ?? null,
    reactionCount: r.reactionCount,
  }))
}
