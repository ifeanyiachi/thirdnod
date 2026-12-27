import { and, eq, inArray, isNotNull, isNull, lt, ne, not, like, notExists } from 'drizzle-orm'
import { db } from '../db'
import {
  accounts,
  aiAgentUsage,
  analyticsEvents,
  carts,
  contacts,
  groupNodContributors,
  groupNods,
  nodRecipients,
  nods,
  notificationPreferences,
  notifications,
  pinnedNods,
  searchQueryLogs,
  sessions,
  socialMediaConnections,
  userBankDetails,
  userProfileSettings,
  users,
  wins,
  wishlistContributions,
  wishlistItems,
  wishlists,
} from '../db/schema'
import { deleteFromR2 } from './storage'

/** Time to change their mind, or for us to look into a complaint. The privacy page promises 60. */
const KEEP_DAYS = 30
const CLEANED_EMAIL = '@deleted.invalid'
const BATCH = 50

/**
 * Removes the personal data of accounts deleted more than 30 days ago. What other people hold
 * stays: nods and cards they were sent (now from "A Thirdnod User"), and orders and payments,
 * which we have to keep. An account that fails is left whole and tried again the next day.
 */
export async function cleanUpDeletedAccounts(now = new Date()) {
  const due = await db
    .select({ id: users.id, email: users.email, image: users.image })
    .from(users)
    .where(
      and(
        isNotNull(users.deletedAt),
        lt(users.deletedAt, new Date(now.getTime() - KEEP_DAYS * 24 * 60 * 60_000)),
        not(like(users.email, `%${CLEANED_EMAIL}`)),
      ),
    )
    .limit(BATCH)

  let cleaned = 0
  let failed = 0
  for (const user of due) {
    try {
      // Files first: once the rows are gone, nothing says which files were theirs.
      await deleteFiles(user)
      await removePersonalData(user.id, now)
      cleaned++
    } catch (error) {
      failed++
      console.error('[account-cleanup] Failed for user', user.id, error)
    }
  }
  return { cleaned, failed }
}

/**
 * Deletes a person's own pictures and unsent voice notes. The address of a file is something they
 * could have copied from someone else, so a file that anyone else also uses is left alone.
 */
async function deleteFiles(user: { id: string; image: string | null }) {
  const [wishRows, draftRows] = await Promise.all([
    db
      .select({ url: wishlistItems.imageUrl })
      .from(wishlistItems)
      .innerJoin(wishlists, eq(wishlists.id, wishlistItems.wishlistId))
      .where(and(eq(wishlists.userId, user.id), isNotNull(wishlistItems.imageUrl))),
    db.select({ url: nods.audioUrl }).from(nods).where(and(eq(nods.senderId, user.id), eq(nods.status, 'draft'), isNotNull(nods.audioUrl))),
  ])

  if (user.image) {
    const [other] = await db.select({ id: users.id }).from(users).where(and(eq(users.image, user.image), ne(users.id, user.id))).limit(1)
    if (!other) await deleteFromR2(user.image, 'avatars/')
  }
  for (const { url } of wishRows) {
    const [other] = await db
      .select({ id: wishlistItems.id })
      .from(wishlistItems)
      .innerJoin(wishlists, eq(wishlists.id, wishlistItems.wishlistId))
      .where(and(eq(wishlistItems.imageUrl, url!), ne(wishlists.userId, user.id)))
      .limit(1)
    if (!other) await deleteFromR2(url!, 'wishlist-images/')
  }
  for (const { url } of draftRows) {
    const rows = await db.select({ senderId: nods.senderId, status: nods.status }).from(nods).where(eq(nods.audioUrl, url!))
    if (rows.every((row) => row.senderId === user.id && row.status === 'draft')) await deleteFromR2(url!, 'nod-audio/')
  }
}

async function removePersonalData(userId: string, now: Date) {
  await db.transaction(async (tx) => {
    const isDraft = and(eq(nods.senderId, userId), eq(nods.status, 'draft'), isNull(nods.groupNodId))
    const myNods = tx.select({ id: nods.id }).from(nods).where(eq(nods.senderId, userId))
    const myGroups = tx.select({ id: groupNods.id }).from(groupNods).where(eq(groupNods.organizerId, userId))

    // Never sent, so nobody else has it. Emptied rather than deleted: an order may point to it.
    await tx.delete(nodRecipients).where(inArray(nodRecipients.nodId, tx.select({ id: nods.id }).from(nods).where(isDraft)))
    await tx
      .update(nods)
      .set({ messageBody: '', summary: null, audioUrl: null, mediaUrl: null, metadata: {}, deletedAt: now })
      .where(isDraft)

    // How to reach the people they wrote to. An email address stays: it's how that person opens the nod.
    await tx
      .update(nodRecipients)
      .set({ phoneNumber: null, instagramHandle: null, twitterHandle: null, facebookProfile: null, deliveryAddress: null })
      .where(inArray(nodRecipients.nodId, myNods))
    await tx.update(nodRecipients).set({ phoneNumber: null, deliveryAddress: null }).where(inArray(nodRecipients.groupNodId, myGroups))
    await tx
      .update(groupNodContributors)
      .set({ contributorEmail: null, contributorEmailHash: null, contributorPhone: null })
      .where(inArray(groupNodContributors.groupNodId, myGroups))
    await tx
      .update(groupNodContributors)
      .set({ contributorEmail: null, contributorEmailHash: null, contributorPhone: null })
      .where(eq(groupNodContributors.userId, userId))

    await tx.update(groupNods).set({ fundingAccountDetails: null }).where(eq(groupNods.organizerId, userId))
    await tx
      .update(groupNods)
      .set({ status: 'deleted', isOpen: false, scheduledPublishAt: null })
      .where(and(eq(groupNods.organizerId, userId), eq(groupNods.status, 'draft')))

    // Money someone gave towards a wish is a payment record; the wish it was for stays with it.
    const myWishlist = tx.select({ id: wishlists.id }).from(wishlists).where(eq(wishlists.userId, userId))
    await tx
      .delete(wishlistItems)
      .where(
        and(
          inArray(wishlistItems.wishlistId, myWishlist),
          notExists(tx.select({ id: wishlistContributions.id }).from(wishlistContributions).where(eq(wishlistContributions.wishlistItemId, wishlistItems.id))),
        ),
      )
    await tx.update(wishlistItems).set({ description: null, imageUrl: null }).where(inArray(wishlistItems.wishlistId, myWishlist))
    await tx.update(wishlists).set({ title: null, isActive: false }).where(eq(wishlists.userId, userId))
    await tx.update(wishlistContributions).set({ message: null }).where(eq(wishlistContributions.contributorUserId, userId))

    for (const table of [
      accounts, aiAgentUsage, analyticsEvents, carts, contacts, notificationPreferences, notifications,
      pinnedNods, searchQueryLogs, sessions, socialMediaConnections, userBankDetails, userProfileSettings, wins,
    ]) {
      await tx.delete(table).where(eq(table.userId, userId))
    }

    await tx
      .update(users)
      .set({
        email: `${userId}${CLEANED_EMAIL}`,
        name: 'A Thirdnod User',
        emailVerified: false,
        displayName: null,
        image: null,
        bio: null,
        username: null,
        whatsappNumber: null,
        shippingAddress: null,
        countryCode: null,
        lastActiveAt: null,
        updatedAt: now,
      })
      .where(eq(users.id, userId))
  })
}
