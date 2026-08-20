import { randomBytes } from 'node:crypto'
import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, ne, desc, count, asc, inArray, isNull } from 'drizzle-orm'
import { getSession, ensureSession } from './auth.functions'
import { db } from './db'
import {
  groupNods,
  groupNodContributors,
  nods,
  nodRecipients,
  users,
  products,
  productImages,
} from './db/schema'
import { env } from './env'
import { sendEmail } from './email'
import { resolveOccasionKey } from './occasions'

function generateInviteCode(): string {
  return randomBytes(10).toString('base64url').slice(0, 12).toLowerCase()
}

const giftModeValues = ['none', 'individual', 'collective'] as const

const customGiftItemSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  price: z.number().min(0),
  imageUrl: z.string().max(500).optional(),
})

const createGroupNodSchema = z.object({
  title: z.string().max(255),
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
})

export const createGroupNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createGroupNodSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const inviteCode = generateInviteCode()
    const now = new Date()

    const [group] = await db
      .insert(groupNods)
      .values({
        organizerId: userId,
        title: data.title || null,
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
        customGiftItems: data.customGiftItems ?? null,
        fundingAccountDetails: data.fundingAccountDetails || null,
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: groupNods.id })

    const groupId = group!.id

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
      displayOrder: 0,
      createdAt: now,
      updatedAt: now,
    })

    return { groupId, inviteCode }
  })

export const getMyGroupNods = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const userId = session.user.id

    const organized = await db
      .select({
        id: groupNods.id,
        title: groupNods.title,
        status: groupNods.status,
        isOpen: groupNods.isOpen,
        inviteCode: groupNods.inviteCode,
        createdAt: groupNods.createdAt,
      })
      .from(groupNods)
      .where(
        and(
          eq(groupNods.organizerId, userId),
          ne(groupNods.status, 'deleted'),
        ),
      )
      .orderBy(desc(groupNods.createdAt))

    const contributed = await db
      .select({
        id: groupNods.id,
        title: groupNods.title,
        status: groupNods.status,
        isOpen: groupNods.isOpen,
        inviteCode: groupNods.inviteCode,
        createdAt: groupNods.createdAt,
      })
      .from(groupNodContributors)
      .innerJoin(groupNods, eq(groupNods.id, groupNodContributors.groupNodId))
      .where(
        and(
          eq(groupNodContributors.userId, userId),
          ne(groupNods.organizerId, userId),
          ne(groupNods.status, 'deleted'),
        ),
      )
      .orderBy(desc(groupNods.createdAt))

    const allIds = [
      ...organized.map((g) => g.id),
      ...contributed.map((g) => g.id),
    ]

    let countMap = new Map<string, number>()
    if (allIds.length > 0) {
      const counts = await db
        .select({
          groupNodId: groupNodContributors.groupNodId,
          value: count(),
        })
        .from(groupNodContributors)
        .where(inArray(groupNodContributors.groupNodId, allIds))
        .groupBy(groupNodContributors.groupNodId)
      countMap = new Map(counts.map((c) => [c.groupNodId, c.value]))
    }

    return [
      ...organized.map((g) => ({
        ...g,
        contributorCount: countMap.get(g.id) ?? 0,
        role: 'organizer' as const,
      })),
      ...contributed.map((g) => ({
        ...g,
        contributorCount: countMap.get(g.id) ?? 0,
        role: 'contributor' as const,
      })),
    ]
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

    if (!group) throw new Error('Group nod not found or not authorized')
    if (group.status === 'published') throw new Error('Cannot update a published group nod')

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
    if (data.giftMode !== undefined) {
      updates.giftMode = data.giftMode
    }
    if (data.collectiveGiftId !== undefined) {
      updates.collectiveGiftId = data.collectiveGiftId
    }
    if (data.collectiveGiftTarget !== undefined) {
      updates.collectiveGiftTarget = data.collectiveGiftTarget
    }

    await db.update(groupNods).set(updates).where(eq(groupNods.id, data.groupId))

    return { success: true }
  })

export const getGroupNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [group] = await db
      .select()
      .from(groupNods)
      .where(
        and(eq(groupNods.id, groupId), ne(groupNods.status, 'deleted')),
      )

    if (!group) throw new Error('Group nod not found')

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
      if (!contributor) throw new Error('Group nod not found')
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
        nudgeSentAt: groupNodContributors.nudgeSentAt,
      })
      .from(groupNodContributors)
      .where(eq(groupNodContributors.groupNodId, groupId))
      .orderBy(asc(groupNodContributors.displayOrder))

    const contributorNodIds = contributors.map((c) => c.nodId).filter(Boolean) as string[]
    const nodRows = contributorNodIds.length
      ? await db
          .select({ id: nods.id, messageBody: nods.messageBody })
          .from(nods)
          .where(inArray(nods.id, contributorNodIds))
      : []
    const nodBodyMap = new Map(nodRows.map((n) => [n.id, n.messageBody]))

    const contributorsWithNods = contributors.map((c) => {
      if (!c.nodId) return { ...c, messagePreview: null }
      const body = nodBodyMap.get(c.nodId)
      return { ...c, messagePreview: body?.slice(0, 100) ?? null }
    })

    const [recipient] = await db
      .select({
        recipientName: nodRecipients.recipientName,
        email: nodRecipients.email,
      })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, groupId))

    const [coverCard] = await db
      .select({
        id: nods.id,
        messageBody: nods.messageBody,
      })
      .from(nods)
      .where(
        and(
          eq(nods.groupNodId, groupId),
          eq(nods.isCoverCard, true),
        ),
      )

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

    const appUrl = env.APP_URL

    return {
      group: isOrganizer ? group : { ...group, inviteCode: undefined },
      contributors: contributorsWithNods,
      recipient: recipient ?? null,
      isOrganizer,
      inviteUrl: isOrganizer ? `${appUrl}/group/${group.inviteCode}` : null,
      coverCard: coverCard ?? null,
      collectiveGift,
      totalPledged,
    }
  })

export const getGroupNodByInvite = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.string().min(1).parse(data))
  .handler(async ({ data: inviteCode }) => {
    const session = await getSession()
    const userId = session?.user.id ?? null

    const [group] = await db
      .select({
        id: groupNods.id,
        title: groupNods.title,
        occasion: groupNods.occasion,
        status: groupNods.status,
        isOpen: groupNods.isOpen,
        inviteCode: groupNods.inviteCode,
        submissionDeadline: groupNods.submissionDeadline,
        organizerId: groupNods.organizerId,
      })
      .from(groupNods)
      .where(
        and(
          eq(groupNods.inviteCode, inviteCode),
          ne(groupNods.status, 'deleted'),
        ),
      )

    if (!group) return null

    const [
      [organizer],
      [recipient],
      contributorRows,
      existingContribution,
    ] = await Promise.all([
      db.select({ name: users.name }).from(users).where(eq(users.id, group.organizerId)),
      db.select({ recipientName: nodRecipients.recipientName }).from(nodRecipients).where(eq(nodRecipients.groupNodId, group.id)),
      db
        .select({
          contributorName: groupNodContributors.contributorName,
          photoUrl: groupNodContributors.photoUrl,
          nodId: groupNodContributors.nodId,
          userId: groupNodContributors.userId,
        })
        .from(groupNodContributors)
        .where(eq(groupNodContributors.groupNodId, group.id))
        .orderBy(asc(groupNodContributors.displayOrder), asc(groupNodContributors.createdAt)),
      userId
        ? db.select({ id: groupNodContributors.id }).from(groupNodContributors).where(and(eq(groupNodContributors.groupNodId, group.id), eq(groupNodContributors.userId, userId)))
        : Promise.resolve([]),
    ])

    const alreadyContributed = existingContribution.length > 0
    const contributorsWithNods = contributorRows.filter((c) => c.nodId !== null)

    // Seats for the Gathering surface: everyone at the table so far. A lit seat
    // = message written (nodId present); a dim seat = invited/awaited. Capped so
    // the payload stays small; the surface collapses the rest into a "+N" tile.
    const seats = contributorRows.slice(0, 30).map((c, i) => ({
      id: String(i),
      name: c.contributorName,
      photoUrl: c.photoUrl,
      filled: c.nodId !== null,
      isOrganizer: c.userId != null && c.userId === group.organizerId,
    }))

    const deadlinePassed = group.submissionDeadline
      ? new Date() > new Date(group.submissionDeadline)
      : false

    return {
      groupId: group.id,
      title: group.title,
      occasion: resolveOccasionKey(group.occasion),
      status: group.status,
      isOpen: group.isOpen,
      recipientName: recipient?.recipientName ?? null,
      organizerName: organizer?.name ?? 'Someone',
      contributorCount: contributorRows.length,
      contributedCount: contributorsWithNods.length,
      contributorNames: contributorsWithNods
        .slice(0, 3)
        .map((c) => c.contributorName),
      seats,
      submissionDeadline: group.submissionDeadline,
      deadlinePassed,
      alreadyContributed,
      isAuthenticated: !!userId,
    }
  })

export const deleteGroupNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const [group] = await db
      .select({ organizerId: groupNods.organizerId })
      .from(groupNods)
      .where(eq(groupNods.id, groupId))
    if (!group) throw new Error('Group nod not found')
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

    if (!group) throw new Error('Group nod not found')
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
        contributorName: groupNodContributors.contributorName,
        nudgeSentAt: groupNodContributors.nudgeSentAt,
      })
      .from(groupNodContributors)
      .where(
        and(
          eq(groupNodContributors.groupNodId, groupId),
          isNull(groupNodContributors.nodId),
          ne(groupNodContributors.userId, userId),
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

    const inviteLink = `${env.APP_URL}/group/${group.inviteCode}`
    const now = new Date()
    let sentCount = 0

    for (const contributor of pendingContributors) {
      if (!contributor.contributorEmail) continue

      await sendEmail({
        to: contributor.contributorEmail,
        subject: `Reminder: Add your message for ${recipient?.recipientName ?? 'the group nod'}`,
        html: `
          <p>Hey ${contributor.contributorName}!</p>
          <p>${session.user.name} is reminding you to add your message to "${group.title || 'a group nod'}" for ${recipient?.recipientName ?? 'someone special'}.</p>
          <p>It only takes a minute:</p>
          <p><a href="${inviteLink}">${inviteLink}</a></p>
          <p style="color:#666;font-size:13px;">Sent via Thirdnod</p>
        `,
      })

      await db
        .update(groupNodContributors)
        .set({ nudgeSentAt: now })
        .where(eq(groupNodContributors.id, contributor.id))

      sentCount++
    }

    // Only a group-wide nudge consumes the shared group cooldown; a single-seat
    // nudge is rate-limited by the contributor's own nudgeSentAt (set above).
    if (!targetContributorId) {
      await db
        .update(groupNods)
        .set({ lastManualNudgeAt: now, updatedAt: now })
        .where(eq(groupNods.id, groupId))
    }

    return { sentCount, contributorId: targetContributorId }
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

    if (!group) throw new Error('Group nod not found')
    if (group.organizerId !== session.user.id) throw new Error('Not authorized')

    await db
      .update(groupNods)
      .set({ autoNudgeEnabled: data.enabled, updatedAt: new Date() })
      .where(eq(groupNods.id, data.groupId))

    return { success: true }
  })
