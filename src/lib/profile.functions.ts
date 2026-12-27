import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, and, desc, isNull, or, sql } from 'drizzle-orm'
import { getSession } from './auth.functions'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { getOrSetCached } from './cache'
import { summarize } from './utils'
import {
  users,
  nods,
  nodRecipients,
  userProfileSettings,
  wishlists,
  wishlistItems,
  featureFlags,
  designAssets,
  nodSwatches,
} from './db/schema'

const NODS_LIMIT = 20

export const getPublicProfile = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.string().parse(data))
  .handler(async ({ data: username }) => {
    const { ok } = await rateLimitByHeaders(getRequestHeaders(), { name: 'public-profile', limit: 60, windowMs: 60_000 })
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
      wishlistEnabled: privacy?.wishlistEnabled ?? false,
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
        wishlist: null,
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

    const loadPublicSections = () => Promise.all([
      showReceived ? getProfileReceivedNods(user.id, user.email) : null,
      showSent ? getProfileSentNods(user.id) : null,
      settings.wishlistEnabled ? getProfileWishlist(user.id) : null,
    ])
    const [receivedNods, sentNods, wishlistData] = !isOwner
      ? await getOrSetCached({
          namespace: 'public_profile',
          key: `${user.id}:${settings.receivedNodsVisibility}:${settings.sentNodsVisibility}:${settings.wishlistEnabled}`,
          ttlMs: 20_000,
          loader: loadPublicSections,
        })
      : await loadPublicSections()

    return {
      profile,
      private: false as const,
      isOwner,
      sendMeNodEnabled: settings.sendMeNodEnabled,
      receivedNods,
      sentNods,
      wishlist: wishlistData,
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
      backgroundColorHex: designAssets.colorHex,
      backgroundFileUrl: designAssets.fileUrl,
      swatchPreviewUrl: nodSwatches.previewUrl,
      hasGiftCard: sql<boolean>`EXISTS (
        SELECT 1 FROM gift_card_transactions
        WHERE gift_card_transactions.nod_id = ${nods.id}
      )`,
      reactionCount: sql<number>`(
        SELECT count(*) FROM nod_reactions
        WHERE nod_reactions.nod_id = ${nods.id}
      )`.mapWith(Number),
    })
    .from(nodRecipients)
    .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
    .innerJoin(users, eq(users.id, nods.senderId))
    .leftJoin(
      designAssets,
      eq(designAssets.id, sql`(${nods.customization}->>'backgroundId')::uuid`),
    )
    .leftJoin(
      nodSwatches,
      eq(nodSwatches.id, sql`(${nods.customization}->>'swatchId')::uuid`),
    )
    .where(
      and(
        or(
          eq(nodRecipients.claimedByUserId, userId),
          eq(nodRecipients.recipientUserId, userId),
          eq(nodRecipients.email, userEmail),
        ),
        eq(nods.status, 'published'),
        isNull(nods.deletedAt),
        eq(nods.hiddenFromWall, false),
        // A profile is public: company posts and cards on group nods have their own audience.
        isNull(nods.workspaceId),
        isNull(nods.groupNodId),
      ),
    )
    .orderBy(desc(nods.publishedAt))
    .limit(NODS_LIMIT)

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    summary: summarize(r.summary, r.messageBody, 100),
    messagePreview: r.messageBody?.slice(0, 200) ?? null,
    publishedAt: r.publishedAt,
    senderName: r.senderDisplayName || r.senderName,
    backgroundColorHex: r.backgroundColorHex ?? null,
    backgroundFileUrl: r.backgroundFileUrl ?? null,
    swatchPreviewUrl: r.swatchPreviewUrl ?? null,
    hasGiftCard: r.hasGiftCard ?? false,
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
      backgroundColorHex: designAssets.colorHex,
      backgroundFileUrl: designAssets.fileUrl,
      swatchPreviewUrl: nodSwatches.previewUrl,
      hasGiftCard: sql<boolean>`EXISTS (
        SELECT 1 FROM gift_card_transactions
        WHERE gift_card_transactions.nod_id = ${nods.id}
      )`,
      reactionCount: sql<number>`(
        SELECT count(*) FROM nod_reactions
        WHERE nod_reactions.nod_id = ${nods.id}
      )`.mapWith(Number),
    })
    .from(nods)
    .leftJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
    .leftJoin(
      designAssets,
      eq(designAssets.id, sql`(${nods.customization}->>'backgroundId')::uuid`),
    )
    .leftJoin(
      nodSwatches,
      eq(nodSwatches.id, sql`(${nods.customization}->>'swatchId')::uuid`),
    )
    .where(
      and(
        eq(nods.senderId, userId),
        eq(nods.status, 'published'),
        isNull(nods.deletedAt),
        eq(nods.hiddenFromWall, false),
        // A profile is public: company posts and cards on group nods have their own audience.
        isNull(nods.workspaceId),
        isNull(nods.groupNodId),
      ),
    )
    .orderBy(desc(nods.publishedAt))
    .limit(NODS_LIMIT)

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    summary: summarize(r.summary, r.messageBody, 100),
    messagePreview: r.messageBody?.slice(0, 200) ?? null,
    publishedAt: r.publishedAt,
    recipientName: r.recipientName ?? null,
    backgroundColorHex: r.backgroundColorHex ?? null,
    backgroundFileUrl: r.backgroundFileUrl ?? null,
    swatchPreviewUrl: r.swatchPreviewUrl ?? null,
    hasGiftCard: r.hasGiftCard ?? false,
    reactionCount: r.reactionCount,
  }))
}

async function getProfileWishlist(userId: string) {
  const [flag] = await db
    .select({ enabled: featureFlags.enabled })
    .from(featureFlags)
    .where(eq(featureFlags.key, 'wishlist_enabled'))
    .limit(1)

  if (!flag?.enabled) return null

  const [wishlist] = await db
    .select({ id: wishlists.id, title: wishlists.title })
    .from(wishlists)
    .where(and(eq(wishlists.userId, userId), eq(wishlists.isActive, true)))
    .limit(1)

  if (!wishlist) return null

  const items = await db
    .select({
      id: wishlistItems.id,
      itemType: wishlistItems.itemType,
      name: wishlistItems.name,
      description: wishlistItems.description,
      imageUrl: wishlistItems.imageUrl,
      price: wishlistItems.price,
      currencyCode: wishlistItems.currencyCode,
      productId: wishlistItems.productId,
      isFulfilled: wishlistItems.isFulfilled,
      displayOrder: wishlistItems.displayOrder,
    })
    .from(wishlistItems)
    .where(eq(wishlistItems.wishlistId, wishlist.id))
    .orderBy(sql`${wishlistItems.displayOrder} asc`)

  return { title: wishlist.title, items }
}
