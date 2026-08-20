import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, ne } from 'drizzle-orm'
import { customizationSchema } from '@/lib/schemas'
import { resolveOccasionKey } from './occasions'
import { getSession, ensureSession } from './auth.functions'
import { db } from './db'
import {
  groupNods,
  groupNodContributors,
  nods,
  nodRecipients,
  users,
  designAssets,
  nodSwatches,
  products,
  productImages,
} from './db/schema'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { sendEmail, escapeHtml } from './email'
import { env } from './env'
import { rateLimit } from './rate-limit'

const contributeSchema = z.object({
  groupId: z.uuid(),
  messageBody: z.string().min(1).max(3000),
  summary: z.string().max(150).optional(),
  photoUrl: z.string().max(500).optional(),
  audioUrl: z.string().max(500).optional(),
  audioDurationSecs: z.number().int().min(1).max(60).optional(),
  customization: customizationSchema,
  giftProductId: z.uuid().optional(),
  chipInAmount: z.number().int().min(1).optional(),
})

export const getGroupNodForContribute = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [group] = await db
      .select({
        id: groupNods.id,
        title: groupNods.title,
        occasion: groupNods.occasion,
        status: groupNods.status,
        isOpen: groupNods.isOpen,
        submissionDeadline: groupNods.submissionDeadline,
        themeLocked: groupNods.themeLocked,
        lockedBackgroundId: groupNods.lockedBackgroundId,
        lockedSwatchId: groupNods.lockedSwatchId,
        giftMode: groupNods.giftMode,
        collectiveGiftId: groupNods.collectiveGiftId,
        collectiveGiftTarget: groupNods.collectiveGiftTarget,
      })
      .from(groupNods)
      .where(
        and(eq(groupNods.id, groupId), ne(groupNods.status, 'deleted')),
      )

    if (!group) throw new Error('Group nod not found')
    if (group.status !== 'draft')
      throw new Error('Group nod is no longer accepting contributions')

    const deadlinePassed = !!(
      group.submissionDeadline &&
      new Date() > new Date(group.submissionDeadline)
    )

    const existing = await db
      .select({ nodId: groupNodContributors.nodId })
      .from(groupNodContributors)
      .where(
        and(
          eq(groupNodContributors.groupNodId, groupId),
          eq(groupNodContributors.userId, userId),
        ),
      )

    const hasContributed = existing.some((r) => r.nodId !== null)

    if (hasContributed) throw new Error('You have already contributed to this group nod')

    const [[recipient], lockedBg, lockedSw, collectiveGift] = await Promise.all([
      db.select({ recipientName: nodRecipients.recipientName }).from(nodRecipients).where(eq(nodRecipients.groupNodId, groupId)),
      group.lockedBackgroundId
        ? db.select({ id: designAssets.id, name: designAssets.name, colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl, type: designAssets.type }).from(designAssets).where(eq(designAssets.id, group.lockedBackgroundId)).then((r) => r[0] ?? null)
        : Promise.resolve(null),
      group.lockedSwatchId
        ? db.select({ id: nodSwatches.id, name: nodSwatches.name, previewUrl: nodSwatches.previewUrl }).from(nodSwatches).where(eq(nodSwatches.id, group.lockedSwatchId)).then((r) => r[0] ?? null)
        : Promise.resolve(null),
      group.collectiveGiftId
        ? db.select({ id: products.id, name: products.name, basePrice: products.basePrice, salePrice: products.salePrice })
            .from(products).where(eq(products.id, group.collectiveGiftId))
            .then(async (r) => {
              if (!r[0]) return null
              const [img] = await db.select({ imageUrl: productImages.imageUrl }).from(productImages)
                .where(and(eq(productImages.productId, r[0].id), eq(productImages.isPrimary, true)))
              return { ...r[0], imageUrl: img?.imageUrl ?? null }
            })
        : Promise.resolve(null),
    ])

    let totalPledged = 0
    if (group.giftMode === 'collective') {
      const pledgeRows = await db
        .select({ chipInAmount: groupNodContributors.chipInAmount })
        .from(groupNodContributors)
        .where(eq(groupNodContributors.groupNodId, groupId))
      totalPledged = pledgeRows.reduce((sum, r) => sum + (r.chipInAmount ?? 0), 0)
    }

    return {
      group,
      occasion: resolveOccasionKey(group.occasion),
      deadlinePassed,
      recipientName: recipient?.recipientName ?? null,
      lockedBackground: lockedBg,
      lockedSwatch: lockedSw,
      collectiveGift,
      totalPledged,
    }
  })

export const contributeToGroupNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => contributeSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const [group] = await db
      .select({
        id: groupNods.id,
        organizerId: groupNods.organizerId,
        title: groupNods.title,
        status: groupNods.status,
        isOpen: groupNods.isOpen,
        submissionDeadline: groupNods.submissionDeadline,
      })
      .from(groupNods)
      .where(eq(groupNods.id, data.groupId))

    assertAcceptingContributions(group)

    const existingContributions = await db
      .select({ id: groupNodContributors.id, nodId: groupNodContributors.nodId })
      .from(groupNodContributors)
      .where(
        and(
          eq(groupNodContributors.groupNodId, data.groupId),
          eq(groupNodContributors.userId, userId),
        ),
      )

    if (existingContributions.some((c) => c.nodId !== null)) {
      throw new Error('You have already contributed')
    }

    const now = new Date()
    const isLate = !!(
      group.submissionDeadline &&
      now > new Date(group.submissionDeadline)
    )

    const [nod] = await db
      .insert(nods)
      .values({
        senderId: userId,
        groupNodId: data.groupId,
        nodType: 'group',
        messageBody: data.messageBody,
        summary: data.summary || null,
        audioUrl: data.audioUrl || null,
        audioDurationSecs: data.audioDurationSecs || null,
        customization: data.customization,
        status: 'published',
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: nods.id })

    const nodId = nod!.id

    const existingEntry = existingContributions[0]
    if (existingEntry) {
      await db
        .update(groupNodContributors)
        .set({
          nodId,
          photoUrl: data.photoUrl || null,
          giftProductId: data.giftProductId || null,
          chipInAmount: data.chipInAmount || null,
          isLate,
          updatedAt: now,
        })
        .where(eq(groupNodContributors.id, existingEntry.id))
    } else {
      const [maxOrder] = await db
        .select({ max: groupNodContributors.displayOrder })
        .from(groupNodContributors)
        .where(eq(groupNodContributors.groupNodId, data.groupId))

      await db.insert(groupNodContributors).values({
        groupNodId: data.groupId,
        userId,
        contributorName: session.user.name,
        contributorEmail: session.user.email,
        nodId,
        photoUrl: data.photoUrl || null,
        giftProductId: data.giftProductId || null,
        chipInAmount: data.chipInAmount || null,
        isLate,
        isApproved: group.isOpen,
        displayOrder: (maxOrder?.max ?? 0) + 1,
        createdAt: now,
        updatedAt: now,
      })
    }

    notifyOrganizerOfContribution({
      groupId: data.groupId,
      organizerId: group.organizerId,
      title: group.title,
      contributorName: session.user.name,
      recipientName: null,
    }).catch(console.error)

    return { nodId }
  })

const guestContributeSchema = z.object({
  inviteCode: z.string().min(1),
  contributorName: z.string().min(1).max(255),
  contributorEmail: z.string().max(255).optional(),
  messageBody: z.string().min(1).max(3000),
  summary: z.string().max(150).optional(),
  photoUrl: z.string().max(500).optional(),
  audioUrl: z.string().max(500).optional(),
  audioDurationSecs: z.number().int().min(1).max(60).optional(),
  customization: customizationSchema,
  giftProductId: z.uuid().optional(),
  chipInAmount: z.number().int().min(1).optional(),
})

export const getGroupNodByInviteForContribute = createServerFn({ method: 'GET' })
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
        submissionDeadline: groupNods.submissionDeadline,
        themeLocked: groupNods.themeLocked,
        lockedBackgroundId: groupNods.lockedBackgroundId,
        lockedSwatchId: groupNods.lockedSwatchId,
        giftMode: groupNods.giftMode,
        collectiveGiftId: groupNods.collectiveGiftId,
        collectiveGiftTarget: groupNods.collectiveGiftTarget,
      })
      .from(groupNods)
      .where(
        and(
          eq(groupNods.inviteCode, inviteCode),
          ne(groupNods.status, 'deleted'),
        ),
      )

    if (!group) return null
    if (group.status !== 'draft') return null

    const deadlinePassed = !!(
      group.submissionDeadline &&
      new Date() > new Date(group.submissionDeadline)
    )

    let alreadyContributed = false
    if (userId) {
      const existing = await db
        .select({ nodId: groupNodContributors.nodId })
        .from(groupNodContributors)
        .where(
          and(
            eq(groupNodContributors.groupNodId, group.id),
            eq(groupNodContributors.userId, userId),
          ),
        )
      alreadyContributed = existing.some((r) => r.nodId !== null)
    }

    if (alreadyContributed) return null

    const [[recipient], lockedBg, lockedSw, collectiveGift] = await Promise.all([
      db.select({ recipientName: nodRecipients.recipientName }).from(nodRecipients).where(eq(nodRecipients.groupNodId, group.id)),
      group.lockedBackgroundId
        ? db.select({ id: designAssets.id, name: designAssets.name, colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl, type: designAssets.type }).from(designAssets).where(eq(designAssets.id, group.lockedBackgroundId)).then((r) => r[0] ?? null)
        : Promise.resolve(null),
      group.lockedSwatchId
        ? db.select({ id: nodSwatches.id, name: nodSwatches.name, previewUrl: nodSwatches.previewUrl }).from(nodSwatches).where(eq(nodSwatches.id, group.lockedSwatchId)).then((r) => r[0] ?? null)
        : Promise.resolve(null),
      group.collectiveGiftId
        ? db.select({ id: products.id, name: products.name, basePrice: products.basePrice, salePrice: products.salePrice })
            .from(products).where(eq(products.id, group.collectiveGiftId))
            .then(async (r) => {
              if (!r[0]) return null
              const [img] = await db.select({ imageUrl: productImages.imageUrl }).from(productImages)
                .where(and(eq(productImages.productId, r[0].id), eq(productImages.isPrimary, true)))
              return { ...r[0], imageUrl: img?.imageUrl ?? null }
            })
        : Promise.resolve(null),
    ])

    let totalPledged = 0
    if (group.giftMode === 'collective') {
      const pledgeRows = await db
        .select({ chipInAmount: groupNodContributors.chipInAmount })
        .from(groupNodContributors)
        .where(eq(groupNodContributors.groupNodId, group.id))
      totalPledged = pledgeRows.reduce((sum, r) => sum + (r.chipInAmount ?? 0), 0)
    }

    return {
      group,
      occasion: resolveOccasionKey(group.occasion),
      deadlinePassed,
      recipientName: recipient?.recipientName ?? null,
      isAuthenticated: !!userId,
      userName: session?.user.name ?? null,
      userEmail: session?.user.email ?? null,
      lockedBackground: lockedBg,
      lockedSwatch: lockedSw,
      collectiveGift,
      totalPledged,
    }
  })

export const contributeToGroupNodViaInvite = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => guestContributeSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await getSession()
    const userId = session?.user.id ?? null

    const [group] = await db
      .select({
        id: groupNods.id,
        organizerId: groupNods.organizerId,
        title: groupNods.title,
        status: groupNods.status,
        isOpen: groupNods.isOpen,
        submissionDeadline: groupNods.submissionDeadline,
      })
      .from(groupNods)
      .where(
        and(
          eq(groupNods.inviteCode, data.inviteCode),
          ne(groupNods.status, 'deleted'),
        ),
      )

    assertAcceptingContributions(group)

    if (!userId) {
      const headers = getRequestHeaders() as unknown as Record<string, string>
      const ip = headers['x-forwarded-for']?.split(',')[0]?.trim()
        ?? headers['x-real-ip']
        ?? 'unknown'
      const rl = rateLimit({ name: 'anon-contribute', key: ip, limit: 10, windowMs: 15 * 60_000 })
      if (!rl.ok) throw new Error('Too many contributions, please try again later')

      if (data.contributorEmail) {
        const [existing] = await db
          .select({ id: groupNodContributors.id })
          .from(groupNodContributors)
          .where(
            and(
              eq(groupNodContributors.groupNodId, group.id),
              eq(groupNodContributors.contributorEmail, data.contributorEmail),
            ),
          )
          .limit(1)
        if (existing) throw new Error('A contribution with this email already exists')
      }
    }

    if (userId) {
      const existing = await db
        .select({ nodId: groupNodContributors.nodId })
        .from(groupNodContributors)
        .where(
          and(
            eq(groupNodContributors.groupNodId, group.id),
            eq(groupNodContributors.userId, userId),
          ),
        )
      if (existing.some((c) => c.nodId !== null)) {
        throw new Error('You have already contributed')
      }
    }

    const now = new Date()
    const isLate = !!(
      group.submissionDeadline &&
      now > new Date(group.submissionDeadline)
    )

    const [nod] = await db
      .insert(nods)
      .values({
        senderId: userId,
        groupNodId: group.id,
        nodType: 'group',
        messageBody: data.messageBody,
        summary: data.summary || null,
        audioUrl: data.audioUrl || null,
        audioDurationSecs: data.audioDurationSecs || null,
        customization: data.customization,
        status: 'published',
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: nods.id })

    const nodId = nod!.id

    if (userId) {
      const [existingEntry] = await db
        .select({ id: groupNodContributors.id })
        .from(groupNodContributors)
        .where(
          and(
            eq(groupNodContributors.groupNodId, group.id),
            eq(groupNodContributors.userId, userId),
          ),
        )

      if (existingEntry) {
        await db
          .update(groupNodContributors)
          .set({ nodId, photoUrl: data.photoUrl || null, giftProductId: data.giftProductId || null, chipInAmount: data.chipInAmount || null, isLate, updatedAt: now })
          .where(eq(groupNodContributors.id, existingEntry.id))
      } else {
        const [maxOrder] = await db
          .select({ max: groupNodContributors.displayOrder })
          .from(groupNodContributors)
          .where(eq(groupNodContributors.groupNodId, group.id))

        await db.insert(groupNodContributors).values({
          groupNodId: group.id,
          userId,
          contributorName: data.contributorName,
          contributorEmail: data.contributorEmail || session?.user.email || null,
          nodId,
          photoUrl: data.photoUrl || null,
          giftProductId: data.giftProductId || null,
          chipInAmount: data.chipInAmount || null,
          isLate,
          isApproved: group.isOpen,
          displayOrder: (maxOrder?.max ?? 0) + 1,
          createdAt: now,
          updatedAt: now,
        })
      }
    } else {
      const [maxOrder] = await db
        .select({ max: groupNodContributors.displayOrder })
        .from(groupNodContributors)
        .where(eq(groupNodContributors.groupNodId, group.id))

      await db.insert(groupNodContributors).values({
        groupNodId: group.id,
        userId: null,
        contributorName: data.contributorName,
        contributorEmail: data.contributorEmail || null,
        nodId,
        photoUrl: data.photoUrl || null,
        giftProductId: data.giftProductId || null,
        chipInAmount: data.chipInAmount || null,
        isLate,
        isApproved: group.isOpen,
        displayOrder: (maxOrder?.max ?? 0) + 1,
        createdAt: now,
        updatedAt: now,
      })
    }

    const [recipient] = await db
      .select({ recipientName: nodRecipients.recipientName })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, group.id))

    notifyOrganizerOfContribution({
      groupId: group.id,
      organizerId: group.organizerId,
      title: group.title,
      contributorName: data.contributorName,
      recipientName: recipient?.recipientName ?? null,
    }).catch(console.error)

    return { nodId, recipientName: recipient?.recipientName ?? null }
  })

export const approveContribution = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: contributorId }) => {
    const session = await ensureSession()
    const [contributor] = await db
      .select({ groupNodId: groupNodContributors.groupNodId })
      .from(groupNodContributors)
      .where(eq(groupNodContributors.id, contributorId))
    if (!contributor) throw new Error('Contributor not found')

    await ensureGroupOrganizer(contributor.groupNodId, session.user.id)

    await db
      .update(groupNodContributors)
      .set({ isApproved: true })
      .where(eq(groupNodContributors.id, contributorId))
    return { approved: true }
  })

export const removeContribution = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: contributorId }) => {
    const session = await ensureSession()
    const [contributor] = await db
      .select({
        groupNodId: groupNodContributors.groupNodId,
        nodId: groupNodContributors.nodId,
      })
      .from(groupNodContributors)
      .where(eq(groupNodContributors.id, contributorId))
    if (!contributor) throw new Error('Contributor not found')

    await ensureGroupOrganizer(contributor.groupNodId, session.user.id)

    if (contributor.nodId) {
      await db.delete(nods).where(eq(nods.id, contributor.nodId))
    }
    await db.delete(groupNodContributors).where(eq(groupNodContributors.id, contributorId))
    return { removed: true }
  })

const reorderSchema = z.object({
  groupId: z.uuid(),
  orderedIds: z.array(z.uuid()),
})

export const reorderContributions = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => reorderSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    await ensureGroupOrganizer(data.groupId, session.user.id)

    if (data.orderedIds.length > 0) {
      await db.transaction(async (tx) => {
        for (let i = 0; i < data.orderedIds.length; i++) {
          await tx
            .update(groupNodContributors)
            .set({ displayOrder: i })
            .where(
              and(
                eq(groupNodContributors.id, data.orderedIds[i]!),
                eq(groupNodContributors.groupNodId, data.groupId),
              ),
            )
        }
      })
    }
    return { reordered: true }
  })

const coverCardSchema = z.object({
  groupId: z.uuid(),
  messageBody: z.string().min(1).max(3000),
})

export const saveCoverCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => coverCardSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const group = await ensureGroupOrganizer(data.groupId, userId)
    if (group.status !== 'draft') throw new Error('Cannot edit a published group nod')

    const now = new Date()

    const [existing] = await db
      .select({ id: nods.id })
      .from(nods)
      .where(
        and(
          eq(nods.groupNodId, data.groupId),
          eq(nods.isCoverCard, true),
        ),
      )

    if (existing) {
      await db
        .update(nods)
        .set({ messageBody: data.messageBody, updatedAt: now })
        .where(eq(nods.id, existing.id))
      return { nodId: existing.id }
    }

    const [nod] = await db
      .insert(nods)
      .values({
        senderId: userId,
        groupNodId: data.groupId,
        nodType: 'group',
        messageBody: data.messageBody,
        isCoverCard: true,
        customization: {},
        status: 'published',
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: nods.id })

    return { nodId: nod!.id }
  })

export const deleteCoverCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()

    await ensureGroupOrganizer(groupId, session.user.id)

    await db
      .delete(nods)
      .where(
        and(
          eq(nods.groupNodId, groupId),
          eq(nods.isCoverCard, true),
        ),
      )

    return { deleted: true }
  })

/* ─── Guards ───────────────────────────────────────────────────────────── */

function assertAcceptingContributions(
  group: { status: string | null } | undefined,
) {
  if (!group) throw new Error('Group nod not found')
  if (group.status !== 'draft')
    throw new Error('Group nod is no longer accepting contributions')
}

async function ensureGroupOrganizer(groupNodId: string, userId: string) {
  const [group] = await db
    .select({
      id: groupNods.id,
      organizerId: groupNods.organizerId,
      status: groupNods.status,
    })
    .from(groupNods)
    .where(eq(groupNods.id, groupNodId))

  if (!group) throw new Error('Group nod not found')
  if (group.organizerId !== userId) throw new Error('Not authorized')
  return group
}

/* ─── Email Notifications ──────────────────────────────────────────────── */

async function notifyOrganizerOfContribution(ctx: {
  groupId: string
  organizerId: string
  title: string | null
  contributorName: string
  recipientName: string | null
}) {
  const [organizer] = await db
    .select({ email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, ctx.organizerId))

  if (!organizer?.email) return

  const appUrl = env.APP_URL
  const manageUrl = `${appUrl}/groups/${ctx.groupId}`

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head>
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="padding:32px;">
          <p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(organizer.name || 'there')},<br><br>
            <strong>${escapeHtml(ctx.contributorName)}</strong> just added their message to your group nod${ctx.recipientName ? ` for ${escapeHtml(ctx.recipientName)}` : ''}${ctx.title ? ` "${escapeHtml(ctx.title)}"` : ''}.
          </p>
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
            <tr><td align="center">
              <a href="${manageUrl}" style="display:inline-block;background:#e8614d;color:#ffffff;font-size:14px;font-weight:600;padding:10px 28px;border-radius:999px;text-decoration:none;">
                View contributions
              </a>
            </td></tr>
          </table>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:11px;color:#a8a29e;text-align:center;">Thirdnod</p>
    </td></tr>
  </table>
</body>
</html>`

  await sendEmail({
    to: organizer.email,
    subject: `${ctx.contributorName} contributed to your group nod`,
    html,
    text: `${ctx.contributorName} just added their message to your group nod. View it at: ${manageUrl}`,
  }).catch(console.error)
}
