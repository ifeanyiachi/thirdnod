import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, ne, desc, count, asc, inArray, isNull, max, or } from 'drizzle-orm'
import { getSession, ensureSession } from './auth.functions'
import { db } from './db'
import {
  groupNods,
  groupNodContributors,
  nods,
  nodReactions,
  nodRecipients,
  users,
  products,
  productImages,
} from './db/schema'
import { env } from './env'
import { recipientLink } from './recipient-link'
import { generateCode } from './slug'
import { resolveInvite } from './services/group-links'
import { sendEmail, escapeHtml } from './email'
import { nameForEmail } from './email-templates'
import { claimEmail } from './services/email-limits'
import { resolveOccasionKey } from './occasions'
import { hashContributorEmail } from './contributor-email-hash'
import { ANONYMOUS_SIGNER, publicSignerNames, toPublicSeats } from './group-invite-public'
import { contributorInviteUrl, groupInviteUrl, publicCardPath, whatsappReminderUrl } from './group-invite-links'
import { HEX_COLOR_RE } from './group-cover'
import { isCoverDesign, loadCoverOptions, resolveGroupCover, resolveGroupCovers } from './services/group-cover'
import { resolveCardStyles } from './services/group-card-style'
import { getR2PublicUrl } from './r2'
import { isOwnMediaUrl } from './media-url'
import { validateThemeSelection } from './theme-validation'
import { scheduleGroupNudges } from './services/group-nudges'

const giftModeValues = ['none', 'individual', 'collective'] as const

const customGiftItemSchema = z
  .object({
    name: z.string().min(1).max(255),
    description: z.string().max(1000).optional(),
    price: z.number().min(0),
    imageUrl: z.string().max(500).optional(),
    productId: z.uuid().optional(),
  })
  // A shop item's picture is looked up instead (withProductImages).
  .refine((item) => item.productId || !item.imageUrl || isOwnMediaUrl(item.imageUrl), 'Upload the picture first')

/** Shop items show the shop's own picture, whatever address was sent with them. */
async function withProductImages(items: z.infer<typeof customGiftItemSchema>[]) {
  const ids = items.flatMap((item) => item.productId ?? [])
  if (ids.length === 0) return items
  const images = await db
    .select({ productId: productImages.productId, imageUrl: productImages.imageUrl })
    .from(productImages)
    .where(and(inArray(productImages.productId, ids), eq(productImages.isPrimary, true)))
  const byProduct = new Map(images.map((image) => [image.productId, image.imageUrl]))
  return items.map((item) => (item.productId ? { ...item, imageUrl: byProduct.get(item.productId) } : item))
}

const coverFields = {
  coverDesignId: z.uuid().nullable().optional(),
  coverAccent: z.string().regex(HEX_COLOR_RE).nullable().optional(),
  coverFontId: z.uuid().nullable().optional(),
  coverPhotoUrl: z.string().max(500).nullable().optional(),
}

/** Rejects cover values that don't point at a cover design or one of our uploads. */
async function assertValidCover(data: { coverDesignId?: string | null; coverPhotoUrl?: string | null }) {
  if (data.coverDesignId && !(await isCoverDesign(data.coverDesignId))) {
    throw new Error('Unknown cover design')
  }
  if (data.coverPhotoUrl && !data.coverPhotoUrl.startsWith(`${getR2PublicUrl()}/group-covers/`)) {
    throw new Error('Cover photo must be uploaded first')
  }
}

const createGroupNodSchema = z.object({
  title: z.string().max(255),
  description: z.string().max(100).optional(),
  occasion: z.string().max(32).optional(),
  recipientName: z.string().min(1).max(255),
  recipientEmail: z.string().max(255).optional(),
  recipientPhone: z.string().max(30).optional(),
  recipientInstagram: z.string().max(100).optional(),
  recipientTwitter: z.string().max(100).optional(),
  recipientFacebook: z.string().max(255).optional(),
  submissionDeadline: z.string().optional(),
  isOpen: z.boolean().optional(),
  themeLocked: z.boolean().optional(),
  lockedBackgroundId: z.uuid().optional(),
  lockedSwatchId: z.uuid().optional(),
  giftMode: z.enum(giftModeValues).optional(),
  collectiveGiftId: z.uuid().optional(),
  collectiveGiftTarget: z.number().int().min(0).optional(),
  customGiftItems: z.array(customGiftItemSchema).max(10).optional(),
  fundingAccountDetails: z.string().max(1000).optional(),
  ...coverFields,
})

export const createGroupNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createGroupNodSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id
    await assertValidCover(data)
    await validateThemeSelection({
      backgroundId: data.lockedBackgroundId,
      swatchId: data.lockedSwatchId,
    })

    const inviteCode = generateCode()
    const now = new Date()

    const [group] = await db
      .insert(groupNods)
      .values({
        organizerId: userId,
        title: data.title || null,
        description: data.description?.trim() || null,
        occasion: resolveOccasionKey(data.occasion),
        status: 'draft',
        isOpen: data.isOpen ?? true,
        inviteCode,
        submissionDeadline: data.submissionDeadline
          ? new Date(data.submissionDeadline)
          : null,
        themeLocked: data.themeLocked ?? false,
        lockedBackgroundId: data.lockedBackgroundId ?? null,
        lockedSwatchId: data.lockedSwatchId ?? null,
        giftMode: data.giftMode ?? 'none',
        collectiveGiftId: data.collectiveGiftId ?? null,
        collectiveGiftTarget: data.collectiveGiftTarget ?? null,
        customGiftItems: data.customGiftItems ? await withProductImages(data.customGiftItems) : null,
        fundingAccountDetails: data.fundingAccountDetails || null,
        coverDesignId: data.coverDesignId ?? null,
        coverAccent: data.coverAccent ?? null,
        coverFontId: data.coverFontId ?? null,
        coverPhotoUrl: data.coverPhotoUrl ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: groupNods.id })

    const groupId = group!.id
    await scheduleGroupNudges(groupId, data.submissionDeadline ? new Date(data.submissionDeadline) : null)

    await db.insert(nodRecipients).values({
      groupNodId: groupId,
      recipientName: data.recipientName,
      email: data.recipientEmail || null,
      phoneNumber: data.recipientPhone || null,
      instagramHandle: data.recipientInstagram || null,
      twitterHandle: data.recipientTwitter || null,
      facebookProfile: data.recipientFacebook || null,
    })

    await db.insert(groupNodContributors).values({
      groupNodId: groupId,
      userId,
      contributorName: session.user.name,
      contributorEmail: session.user.email,
      contributorEmailHash: hashContributorEmail(session.user.email),
      displayOrder: 0,
      createdAt: now,
      updatedAt: now,
    })

    return { groupId, inviteCode }
  })

/**
 * The /groups list: every card the user organizes or signed, with who it's for,
 * progress and cover. Four queries however many cards there are.
 */
export const getMyGroupNods = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const userId = session.user.id

    const columns = {
      id: groupNods.id,
      title: groupNods.title,
      status: groupNods.status,
      occasion: groupNods.occasion,
      organizerId: groupNods.organizerId,
      submissionDeadline: groupNods.submissionDeadline,
      publishedAt: groupNods.publishedAt,
      scheduledPublishAt: groupNods.scheduledPublishAt,
      createdAt: groupNods.createdAt,
      coverDesignId: groupNods.coverDesignId,
      coverAccent: groupNods.coverAccent,
      coverFontId: groupNods.coverFontId,
      coverPhotoUrl: groupNods.coverPhotoUrl,
      recipientName: nodRecipients.recipientName,
    }

    // Cards the user organizes, plus cards they hold a seat on.
    const rows = await db
      .selectDistinct(columns)
      .from(groupNods)
      .leftJoin(nodRecipients, eq(nodRecipients.groupNodId, groupNods.id))
      .leftJoin(
        groupNodContributors,
        and(eq(groupNodContributors.groupNodId, groupNods.id), eq(groupNodContributors.userId, userId)),
      )
      .where(
        and(
          ne(groupNods.status, 'deleted'),
          or(eq(groupNods.organizerId, userId), eq(groupNodContributors.userId, userId)),
        ),
      )
      .orderBy(desc(groupNods.createdAt))

    const ids = rows.map((g) => g.id)
    const [counts, covers] = await Promise.all([
      ids.length
        ? db
            .select({
              groupNodId: groupNodContributors.groupNodId,
              total: count(),
              signed: count(groupNodContributors.nodId),
            })
            .from(groupNodContributors)
            .where(inArray(groupNodContributors.groupNodId, ids))
            .groupBy(groupNodContributors.groupNodId)
        : [],
      resolveGroupCovers(rows),
    ])
    const countMap = new Map(counts.map((c) => [c.groupNodId, c]))

    return rows.map(({ coverDesignId: _d, coverAccent: _a, coverFontId: _f, coverPhotoUrl: _p, organizerId, ...g }) => ({
      ...g,
      signedCount: countMap.get(g.id)?.signed ?? 0,
      totalCount: countMap.get(g.id)?.total ?? 0,
      cover: covers.get(g.id) ?? null,
      role: organizerId === userId ? ('organizer' as const) : ('contributor' as const),
    }))
  },
)

const updateGroupNodSchema = z.object({
  groupId: z.uuid(),
  submissionDeadline: z.string().nullable().optional(),
  isOpen: z.boolean().optional(),
  themeLocked: z.boolean().optional(),
  lockedBackgroundId: z.uuid().nullable().optional(),
  lockedSwatchId: z.uuid().nullable().optional(),
  giftMode: z.enum(giftModeValues).optional(),
  collectiveGiftId: z.uuid().nullable().optional(),
  collectiveGiftTarget: z.number().int().min(0).nullable().optional(),
  customGiftItems: z.array(customGiftItemSchema).max(10).nullable().optional(),
  fundingAccountDetails: z.string().max(1000).nullable().optional(),
  // Where the card goes when it's sent (B2). Empty clears it.
  recipientEmail: z.union([z.literal(''), z.email().max(255)]).nullable().optional(),
  recipientPhone: z.string().max(30).nullable().optional(),
  ...coverFields,
})

export const updateGroupNod = createServerFn({ method: 'POST' })
  .inputValidator(updateGroupNodSchema)
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [group] = await db
      .select()
      .from(groupNods)
      .where(
        and(eq(groupNods.id, data.groupId), eq(groupNods.organizerId, userId)),
      )

    if (!group) throw new Error('Group card not found or not authorized')
    if (group.status === 'published') throw new Error("This card has already been sent")
    await assertValidCover(data)
    await validateThemeSelection({
      backgroundId: data.lockedBackgroundId,
      swatchId: data.lockedSwatchId,
    })

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.submissionDeadline !== undefined) {
      updates.submissionDeadline = data.submissionDeadline
        ? new Date(data.submissionDeadline)
        : null
    }
    if (data.isOpen !== undefined) {
      updates.isOpen = data.isOpen
    }
    if (data.themeLocked !== undefined) {
      updates.themeLocked = data.themeLocked
    }
    if (data.lockedBackgroundId !== undefined) {
      updates.lockedBackgroundId = data.lockedBackgroundId
    }
    if (data.lockedSwatchId !== undefined) {
      updates.lockedSwatchId = data.lockedSwatchId
    }
    // Cover: undefined leaves a field alone, null clears it.
    for (const key of ['coverDesignId', 'coverAccent', 'coverFontId', 'coverPhotoUrl'] as const) {
      if (data[key] !== undefined) updates[key] = data[key]
    }
    // Gift config: giftMode is authoritative. Callers that touch the gift
    // (the gift step + its dashboard entry point) always send the full config
    // in one call, so we apply the whole shared-pool block or clear it. Calls
    // that omit giftMode (deadline/theme edits) leave the gift untouched.
    let clearPledges = false
    if (data.giftMode !== undefined) {
      updates.giftMode = data.giftMode
      if (data.giftMode === 'collective') {
        updates.collectiveGiftId = data.collectiveGiftId ?? null
        updates.collectiveGiftTarget = data.collectiveGiftTarget ?? null
        updates.customGiftItems = data.customGiftItems ? await withProductImages(data.customGiftItems) : null
        updates.fundingAccountDetails = data.fundingAccountDetails?.trim() || null
      } else {
        // Leaving the shared pool — its config and any pledges are meaningless.
        updates.collectiveGiftId = null
        updates.collectiveGiftTarget = null
        updates.customGiftItems = null
        updates.fundingAccountDetails = null
        clearPledges = group.giftMode === 'collective'
      }
    }

    await db.update(groupNods).set(updates).where(eq(groupNods.id, data.groupId))
    if (data.submissionDeadline) await scheduleGroupNudges(data.groupId, new Date(data.submissionDeadline))

    const recipientUpdates: { email?: string | null; phoneNumber?: string | null } = {}
    if (data.recipientEmail !== undefined) recipientUpdates.email = data.recipientEmail?.trim() || null
    if (data.recipientPhone !== undefined) recipientUpdates.phoneNumber = data.recipientPhone?.trim() || null
    if (Object.keys(recipientUpdates).length > 0) {
      await db.update(nodRecipients).set(recipientUpdates).where(eq(nodRecipients.groupNodId, data.groupId))
    }

    if (clearPledges) {
      await db
        .update(groupNodContributors)
        .set({ chipInAmount: null, updatedAt: new Date() })
        .where(eq(groupNodContributors.groupNodId, data.groupId))
    }

    return { success: true }
  })

export const getGroupNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [row] = await db
      .select()
      .from(groupNods)
      .where(
        and(eq(groupNods.id, groupId), ne(groupNods.status, 'deleted')),
      )

    if (!row) throw new Error('Group card not found')
    // Signers load this too, and the recipient's code opens the card as them.
    const { recipientCode, ...group } = row

    const isOrganizer = group.organizerId === userId

    if (!isOrganizer) {
      const [contributor] = await db
        .select({ id: groupNodContributors.id })
        .from(groupNodContributors)
        .where(
          and(
            eq(groupNodContributors.groupNodId, groupId),
            eq(groupNodContributors.userId, userId),
          ),
        )
        .limit(1)
      if (!contributor) throw new Error('Group card not found')
    }

    const contributors = await db
      .select({
        id: groupNodContributors.id,
        userId: groupNodContributors.userId,
        contributorName: groupNodContributors.contributorName,
        nodId: groupNodContributors.nodId,
        chipInAmount: groupNodContributors.chipInAmount,
        isApproved: groupNodContributors.isApproved,
        displayOrder: groupNodContributors.displayOrder,
        createdAt: groupNodContributors.createdAt,
        updatedAt: groupNodContributors.updatedAt,
        nudgeSentAt: groupNodContributors.nudgeSentAt,
        openedAt: groupNodContributors.openedAt,
        inviteChannel: groupNodContributors.inviteChannel,
        ownGiftNote: groupNodContributors.ownGiftNote,
        isAnonymous: groupNodContributors.isAnonymous,
      })
      .from(groupNodContributors)
      .where(eq(groupNodContributors.groupNodId, groupId))
      .orderBy(asc(groupNodContributors.displayOrder))

    const contributorNodIds = contributors.map((c) => c.nodId).filter(Boolean) as string[]
    const nodRows = contributorNodIds.length
      ? await db
          .select({
            id: nods.id,
            messageBody: nods.messageBody,
            audioUrl: nods.audioUrl,
            audioDurationSecs: nods.audioDurationSecs,
            customization: nods.customization,
          })
          .from(nods)
          .where(inArray(nods.id, contributorNodIds))
      : []
    const nodMap = new Map(nodRows.map((n) => [n.id, n]))
    // How each signed card looks, for the dashboard's card thumbnails.
    const styles = await resolveCardStyles(nodRows)

    // What the recipient left on each card (Phase 6), once it's sent.
    const reactionMap = new Map<string, { emoji: string; count: number }[]>()
    if (group.status === 'published' && contributorNodIds.length) {
      const reactionRows = await db
        .select({ nodId: nodReactions.nodId, emoji: nodReactions.emoji, count: count() })
        .from(nodReactions)
        .where(inArray(nodReactions.nodId, contributorNodIds))
        .groupBy(nodReactions.nodId, nodReactions.emoji)
      for (const r of reactionRows) {
        reactionMap.set(r.nodId, [...(reactionMap.get(r.nodId) ?? []), { emoji: r.emoji, count: Number(r.count) }])
      }
    }

    const contributorsWithNods = contributors.map((c) => {
      const nod = c.nodId ? nodMap.get(c.nodId) : undefined
      if (!nod) return { ...c, messagePreview: null, card: null }
      return {
        ...c,
        messagePreview: nod.messageBody.slice(0, 100),
        card: {
          style: styles.get(nod.id) ?? null,
          voiceSecs: nod.audioUrl ? (nod.audioDurationSecs ?? 0) : null,
          reactions: reactionMap.get(nod.id) ?? [],
        },
      }
    })

    const [recipient] = await db
      .select({
        recipientName: nodRecipients.recipientName,
        email: nodRecipients.email,
        phoneNumber: nodRecipients.phoneNumber,
        deliveryAddress: nodRecipients.deliveryAddress,
        addressChangeAllowed: nodRecipients.addressChangeAllowed,
      })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, groupId))
    // Given by the recipient once they've opened their card.
    const giftAddress = (recipient?.deliveryAddress as { address?: string } | null | undefined)?.address ?? null

    let collectiveGift: { name: string; imageUrl: string | null; price: string } | null = null
    if (group.giftMode === 'collective' && group.collectiveGiftId) {
      const [product] = await db
        .select({ id: products.id, name: products.name, basePrice: products.basePrice, salePrice: products.salePrice })
        .from(products)
        .where(eq(products.id, group.collectiveGiftId))
      if (product) {
        const [img] = await db
          .select({ imageUrl: productImages.imageUrl })
          .from(productImages)
          .where(and(eq(productImages.productId, product.id), eq(productImages.isPrimary, true)))
        collectiveGift = {
          name: product.name,
          imageUrl: img?.imageUrl ?? null,
          price: product.salePrice ?? product.basePrice,
        }
      }
    }

    const totalPledged = contributorsWithNods.reduce((sum, c) => sum + (c.chipInAmount ?? 0), 0)
    const cover = await resolveGroupCover(group)

    const appUrl = env.APP_URL

    return {
      group: isOrganizer ? group : { ...group, inviteCode: undefined },
      // A row's id is the key in that person's own link, which opens their card for editing, so
      // other signers get a stand-in. They also don't learn who chose to be anonymous.
      contributors: isOrganizer
        ? contributorsWithNods
        : contributorsWithNods.map((c, i) => ({
            ...c,
            id: `signer-${i}`,
            ...(c.isAnonymous && c.userId !== userId ? { contributorName: ANONYMOUS_SIGNER, userId: null } : {}),
          })),
      // Only the organizer needs the recipient's contact details.
      recipient: recipient
        ? {
            recipientName: recipient.recipientName,
            email: isOrganizer ? recipient.email : null,
            phoneNumber: isOrganizer ? recipient.phoneNumber : null,
            giftAddress: isOrganizer ? giftAddress : null,
            addressChangeAllowed: isOrganizer && recipient.addressChangeAllowed,
          }
        : null,
      // Opens the card as the recipient sees it.
      recipientUrl: isOrganizer && group.status === 'published' ? recipientLink({ id: groupId, recipientCode }) : null,
      isOrganizer,
      inviteUrl: isOrganizer ? groupInviteUrl(appUrl, group.inviteCode) : null,
      collectiveGift,
      totalPledged,
      cover,
    }
  })

export const getGroupNodByInvite = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.string().min(1).max(64).parse(data))
  .handler(async ({ data: code }) => {
    const invite = await resolveInvite(code)
    if (!invite) return null
    const session = await getSession()
    const userId = session?.user.id ?? null

    const [group] = await db
      .select({
        id: groupNods.id,
        title: groupNods.title,
        occasion: groupNods.occasion,
        status: groupNods.status,
        isOpen: groupNods.isOpen,
        publicCode: groupNods.publicCode,
        description: groupNods.description,
        submissionDeadline: groupNods.submissionDeadline,
        scheduledPublishAt: groupNods.scheduledPublishAt,
        organizerId: groupNods.organizerId,
        coverDesignId: groupNods.coverDesignId,
        coverAccent: groupNods.coverAccent,
        coverFontId: groupNods.coverFontId,
        coverPhotoUrl: groupNods.coverPhotoUrl,
      })
      .from(groupNods)
      .where(
        and(
          eq(groupNods.id, invite.groupId),
          ne(groupNods.status, 'deleted'),
        ),
      )

    if (!group) return null

    const [
      [organizer],
      [recipient],
      contributorRows,
      existingContribution,
      cover,
    ] = await Promise.all([
      db.select({ name: users.name }).from(users).where(eq(users.id, group.organizerId)),
      db.select({ recipientName: nodRecipients.recipientName }).from(nodRecipients).where(eq(nodRecipients.groupNodId, group.id)),
      db
        .select({
          contributorName: groupNodContributors.contributorName,
          photoUrl: groupNodContributors.photoUrl,
          nodId: groupNodContributors.nodId,
          userId: groupNodContributors.userId,
          isAnonymous: groupNodContributors.isAnonymous,
        })
        .from(groupNodContributors)
        .where(eq(groupNodContributors.groupNodId, group.id))
        .orderBy(asc(groupNodContributors.displayOrder), asc(groupNodContributors.createdAt)),
      userId
        ? db.select({ id: groupNodContributors.id }).from(groupNodContributors).where(and(eq(groupNodContributors.groupNodId, group.id), eq(groupNodContributors.userId, userId)))
        : Promise.resolve([]),
      resolveGroupCover(group),
    ])

    const alreadyContributed = existingContribution.length > 0
    const contributorsWithNods = contributorRows.filter((c) => c.nodId !== null)

    // Seats for the Gathering surface: everyone at the table so far. A lit seat
    // = message written (nodId present); a dim seat = invited/awaited. Capped so
    // the payload stays small; the surface collapses the rest into a "+N" tile.
    // Anyone with the link can load this, so only signers' first names go out.
    const seats = toPublicSeats(contributorRows.slice(0, 30), group.organizerId)

    const deadlinePassed = group.submissionDeadline
      ? new Date() > new Date(group.submissionDeadline)
      : false

    return {
      /** Where the sent card opens for anyone. */
      cardPath: publicCardPath(group),
      /** Opened with one person's own link. */
      personal: invite.contributorId !== null,
      title: group.title,
      occasion: resolveOccasionKey(group.occasion),
      status: group.status,
      isOpen: group.isOpen,
      recipientName: recipient?.recipientName ?? null,
      organizerName: organizer?.name ?? 'Someone',
      contributorCount: contributorRows.length,
      contributedCount: contributorsWithNods.length,
      contributorNames: publicSignerNames(contributorRows),
      seats,
      // The organizer's line for the card (B3).
      description: group.description,
      submissionDeadline: group.submissionDeadline,
      scheduledPublishAt: group.scheduledPublishAt,
      deadlinePassed,
      alreadyContributed,
      isAuthenticated: !!userId,
      cover,
    }
  })

/** The cover picker's designs and name fonts. */
export const getGroupCoverOptions = createServerFn({ method: 'GET' }).handler(async () => {
  await ensureSession()
  return loadCoverOptions()
})

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Auto-detect how to reach an invitee from a single free-text contact field. */
function detectChannel(contact: string): 'email' | 'whatsapp' {
  return EMAIL_RE.test(contact.trim()) ? 'email' : 'whatsapp'
}

const inviteContributorsSchema = z.object({
  groupId: z.uuid(),
  people: z
    .array(
      z.object({
        name: z.string().min(1).max(255),
        contact: z.string().min(1).max(255),
      }),
    )
    .min(1)
    .max(50),
})

/**
 * Bulk-invite people to a gathering. Each person becomes an invited
 * `group_nod_contributors` row (no nodId yet). Email invites are sent via SES;
 * WhatsApp invites can't be sent server-side, so we return a wa.me deep-link
 * the organizer opens to forward the message. Everyone gets their own link, so
 * opening it can flip their row to "opened".
 */
export const inviteContributors = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => inviteContributorsSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [group] = await db
      .select({
        organizerId: groupNods.organizerId,
        inviteCode: groupNods.inviteCode,
        title: groupNods.title,
        status: groupNods.status,
      })
      .from(groupNods)
      .where(eq(groupNods.id, data.groupId))

    if (!group) throw new Error('Group card not found')
    if (group.organizerId !== userId) throw new Error('Not authorized')
    if (group.status !== 'draft') throw new Error('This card is no longer collecting signatures')

    const [recipient] = await db
      .select({ recipientName: nodRecipients.recipientName })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, data.groupId))
    const recipientName = recipient?.recipientName ?? 'someone special'

    const [maxOrder] = await db
      .select({ max: max(groupNodContributors.displayOrder) })
      .from(groupNodContributors)
      .where(eq(groupNodContributors.groupNodId, data.groupId))
    let order = (maxOrder?.max ?? 0) + 1

    // De-dupe within the submitted list (case-insensitive contact).
    const seen = new Set<string>()
    const people = data.people.filter((p) => {
      const key = p.contact.trim().toLowerCase()
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    // Emails already on this gathering's list — inviting them again would add a
    // second row for the same person.
    const existingByHash = new Map(
      (
        await db
          .select({
            id: groupNodContributors.id,
            inviteCode: groupNodContributors.inviteCode,
            hash: groupNodContributors.contributorEmailHash,
          })
          .from(groupNodContributors)
          .where(eq(groupNodContributors.groupNodId, data.groupId))
      )
        .filter((r) => r.hash)
        .map((r) => [r.hash!, { id: r.id, inviteCode: r.inviteCode }]),
    )

    const now = new Date()
    const results: {
      id: string
      name: string
      channel: 'email' | 'whatsapp'
      contact: string
      inviteUrl: string
      whatsappUrl: string | null
      emailSent: boolean
      /** Not emailed because of the daily limit. The link still works. */
      emailLimited: boolean
      alreadyInvited: boolean
    }[] = []

    for (const person of people) {
      const contact = person.contact.trim()
      const channel = detectChannel(contact)
      const emailHash = channel === 'email' ? hashContributorEmail(contact) : null

      const existing = emailHash ? existingByHash.get(emailHash) : undefined
      if (existing) {
        results.push({
          id: existing.id,
          name: person.name.trim(),
          channel,
          contact,
          inviteUrl: contributorInviteUrl(env.APP_URL, group.inviteCode, existing),
          whatsappUrl: null,
          emailSent: false,
          emailLimited: false,
          alreadyInvited: true,
        })
        continue
      }

      const [row] = await db
        .insert(groupNodContributors)
        .values({
          groupNodId: data.groupId,
          contributorName: person.name.trim(),
          contributorEmail: channel === 'email' ? contact : null,
          contributorEmailHash: emailHash,
          contributorPhone: channel === 'whatsapp' ? contact : null,
          inviteChannel: channel,
          inviteCode: generateCode(),
          displayOrder: order++,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: groupNodContributors.id, inviteCode: groupNodContributors.inviteCode })

      const rowId = row!.id
      if (emailHash) existingByHash.set(emailHash, row!)
      const inviteUrl = contributorInviteUrl(env.APP_URL, group.inviteCode, row!)

      let emailSent = false
      let emailLimited = false
      let whatsappUrl: string | null = null

      if (channel === 'email') {
        emailLimited = !(await claimEmail(userId, 'invite', contact))
        if (!emailLimited) {
          const [toName, fromName, forName, title] = [person.name, session.user.name, recipientName, group.title ?? ''].map((v) => nameForEmail(v))
          const result = await sendEmail({
            to: contact,
            subject: `You're invited to sign ${forName}'s card`,
            html: `
<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;"><tr><td align="center">
    <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;"><tr><td style="padding:32px;">
      <p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">
        Hi ${escapeHtml(toName!)},<br><br>
        ${escapeHtml(fromName!)} invited you to sign a group card for <strong>${escapeHtml(forName!)}</strong>${title ? ` &mdash; "${escapeHtml(title)}"` : ''}.
      </p>
      <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;"><tr><td align="center">
        <a href="${inviteUrl}" style="display:inline-block;background:#e8614d;color:#ffffff;font-size:14px;font-weight:600;padding:10px 28px;border-radius:999px;text-decoration:none;">Sign the card</a>
      </td></tr></table>
      <p style="margin:20px 0 0;font-size:12px;color:#a8a29e;">No account needed. Takes less than a minute.</p>
    </td></tr></table>
    <p style="margin:16px 0 0;font-size:11px;color:#a8a29e;text-align:center;">Thirdnod</p>
  </td></tr></table>
</body></html>`,
            text: `Hi ${toName}, ${fromName} invited you to sign a group card for ${forName}. Sign it here: ${inviteUrl}`,
          })
          emailSent = result.ok
          if (!result.ok) console.error('[inviteContributors] email failed:', result.error)
        }
      } else {
        const message = `Hi ${person.name.trim()}! ${session.user.name} invited you to sign a card for ${recipientName}. Add your message here: ${inviteUrl}`
        whatsappUrl = whatsappReminderUrl(contact, message)
      }

      results.push({ id: rowId, name: person.name.trim(), channel, contact, inviteUrl, whatsappUrl, emailSent, emailLimited, alreadyInvited: false })
    }

    return { invited: results }
  })

const markInviteOpenedSchema = z.object({
  inviteCode: z.string().min(1).max(64),
  /** On links from before people had their own code. */
  contributorId: z.uuid().optional(),
})

/**
 * Stamp the first time an invited person opens their invite link. Public (the
 * invitee may not have an account). Idempotent — only sets `openedAt` once, and
 * only for a row that belongs to the code's gathering.
 */
export const markInviteOpened = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => markInviteOpenedSchema.parse(data))
  .handler(async ({ data }) => {
    const invite = await resolveInvite(data.inviteCode, data.contributorId)
    if (!invite?.contributorId) return { ok: false }

    await db
      .update(groupNodContributors)
      .set({ openedAt: new Date() })
      .where(
        and(
          eq(groupNodContributors.id, invite.contributorId),
          eq(groupNodContributors.groupNodId, invite.groupId),
          isNull(groupNodContributors.openedAt),
        ),
      )

    return { ok: true }
  })

export const deleteGroupNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const [group] = await db
      .select({ organizerId: groupNods.organizerId })
      .from(groupNods)
      .where(eq(groupNods.id, groupId))
    if (!group) throw new Error('Group card not found')
    if (group.organizerId !== session.user.id) throw new Error('Not authorized')

    await db
      .update(groupNods)
      .set({ status: 'deleted', updatedAt: new Date() })
      .where(eq(groupNods.id, groupId))
    return { deleted: true }
  })

const NUDGE_COOLDOWN_MS = 24 * 60 * 60 * 1000

export const sendNudge = createServerFn({ method: 'POST' })
  // Accepts either a groupId (remind everyone still waiting, one group-level
  // cooldown) or { groupId, contributorId } (the Act 2 "save a seat" spatial
  // nudge — remind one person, cooldown tracked per contributor).
  .inputValidator((data: unknown) =>
    z
      .union([z.uuid(), z.object({ groupId: z.uuid(), contributorId: z.uuid() })])
      .parse(data),
  )
  .handler(async ({ data }) => {
    const groupId = typeof data === 'string' ? data : data.groupId
    const targetContributorId = typeof data === 'string' ? null : data.contributorId
    const session = await ensureSession()
    const userId = session.user.id

    const [group] = await db
      .select({
        organizerId: groupNods.organizerId,
        title: groupNods.title,
        inviteCode: groupNods.inviteCode,
        lastManualNudgeAt: groupNods.lastManualNudgeAt,
        status: groupNods.status,
      })
      .from(groupNods)
      .where(eq(groupNods.id, groupId))

    if (!group) throw new Error('Group card not found')
    if (group.organizerId !== userId) throw new Error('Not authorized')
    if (group.status !== 'draft') throw new Error('Can only nudge draft groups')

    // Group-wide nudge shares one cooldown; a single-seat nudge is gated per
    // contributor (checked below against that contributor's nudgeSentAt).
    if (!targetContributorId && group.lastManualNudgeAt) {
      const elapsed = Date.now() - new Date(group.lastManualNudgeAt).getTime()
      if (elapsed < NUDGE_COOLDOWN_MS) {
        const hoursLeft = Math.ceil((NUDGE_COOLDOWN_MS - elapsed) / (60 * 60 * 1000))
        throw new Error(`You can send another reminder in ${hoursLeft} hour${hoursLeft === 1 ? '' : 's'}`)
      }
    }

    const pendingContributors = await db
      .select({
        id: groupNodContributors.id,
        contributorEmail: groupNodContributors.contributorEmail,
        contributorPhone: groupNodContributors.contributorPhone,
        contributorName: groupNodContributors.contributorName,
        inviteCode: groupNodContributors.inviteCode,
        nudgeSentAt: groupNodContributors.nudgeSentAt,
      })
      .from(groupNodContributors)
      .where(
        and(
          eq(groupNodContributors.groupNodId, groupId),
          isNull(groupNodContributors.nodId),
          // Invited guests have no userId; a bare `user_id <> organizer` is
          // NULL for them in SQL and would silently skip every one.
          or(isNull(groupNodContributors.userId), ne(groupNodContributors.userId, userId)),
          ...(targetContributorId ? [eq(groupNodContributors.id, targetContributorId)] : []),
        ),
      )

    if (pendingContributors.length === 0) {
      throw new Error(targetContributorId ? 'This person has already contributed' : 'Everyone has already contributed')
    }

    if (targetContributorId) {
      const target = pendingContributors[0]!
      if (target.nudgeSentAt) {
        const elapsed = Date.now() - new Date(target.nudgeSentAt).getTime()
        if (elapsed < NUDGE_COOLDOWN_MS) {
          const hoursLeft = Math.ceil((NUDGE_COOLDOWN_MS - elapsed) / (60 * 60 * 1000))
          throw new Error(`You can remind ${target.contributorName} again in ${hoursLeft} hour${hoursLeft === 1 ? '' : 's'}`)
        }
      }
    }

    const [recipient] = await db
      .select({ recipientName: nodRecipients.recipientName })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, groupId))

    const recipientName = recipient?.recipientName ?? 'someone special'
    const now = new Date()
    let sentCount = 0
    // People we couldn't email: the organizer reminds them on WhatsApp (or by
    // hand when there's no number), so they're reported instead of skipped.
    const needsManual: { id: string; name: string; whatsappUrl: string | null }[] = []

    for (const contributor of pendingContributors) {
      const link = contributorInviteUrl(env.APP_URL, group.inviteCode, contributor)
      const manual = () =>
        needsManual.push({
          id: contributor.id,
          name: contributor.contributorName,
          whatsappUrl: whatsappReminderUrl(
            contributor.contributorPhone,
            `Hi ${contributor.contributorName}! A quick reminder from ${session.user.name}: add your message to ${recipientName}'s card here: ${link}`,
          ),
        })

      if (!contributor.contributorEmail) {
        manual()
        continue
      }

      if (!(await claimEmail(userId, 'invite', contributor.contributorEmail))) {
        manual()
        continue
      }

      const [toName, fromName, forName, title] = [contributor.contributorName, session.user.name, recipientName, group.title ?? ''].map((v) => nameForEmail(v))
      const result = await sendEmail({
          to: contributor.contributorEmail,
          subject: `Reminder: sign ${forName}'s card`,
          html: `
          <p>Hey ${escapeHtml(toName!)}!</p>
          <p>${escapeHtml(fromName!)} is reminding you to sign the group card for ${escapeHtml(forName!)}${title ? ` ("${escapeHtml(title)}")` : ''}.</p>
          <p>It only takes a minute:</p>
          <p><a href="${link}">${link}</a></p>
          <p style="color:#666;font-size:13px;">Sent via Thirdnod</p>
        `,
      })
      if (!result.ok) {
        console.error('[sendNudge] email failed:', result.error)
        manual()
        continue
      }

      await db
        .update(groupNodContributors)
        .set({ nudgeSentAt: now })
        .where(eq(groupNodContributors.id, contributor.id))

      sentCount++
    }

    // Only a group-wide nudge that actually emailed someone consumes the shared
    // group cooldown; a single-seat nudge is rate-limited by the contributor's
    // own nudgeSentAt (set above).
    if (!targetContributorId && sentCount > 0) {
      await db
        .update(groupNods)
        .set({ lastManualNudgeAt: now, updatedAt: now })
        .where(eq(groupNods.id, groupId))
    }

    return { sentCount, contributorId: targetContributorId, needsManual }
  })

export const toggleAutoNudge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z.object({ groupId: z.uuid(), enabled: z.boolean() }).parse(data),
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const [group] = await db
      .select({ organizerId: groupNods.organizerId })
      .from(groupNods)
      .where(eq(groupNods.id, data.groupId))

    if (!group) throw new Error('Group card not found')
    if (group.organizerId !== session.user.id) throw new Error('Not authorized')

    await db
      .update(groupNods)
      .set({ autoNudgeEnabled: data.enabled, updatedAt: new Date() })
      .where(eq(groupNods.id, data.groupId))

    return { success: true }
  })
