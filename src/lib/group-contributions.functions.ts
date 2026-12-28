import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, ne, isNull, isNotNull, asc, max } from 'drizzle-orm'
import { customizationSchema } from '@/lib/schemas'
import { resolveOccasionKey } from './occasions'
import { resolveGroupCover } from './services/group-cover'
import { hashContributorEmail } from './contributor-email-hash'
import { resolveContributionTarget, type CandidateRow } from './group-contribution-target'
import { publicSignerNames } from './group-invite-public'
import { getSession, ensureSession } from './auth.functions'
import { resolveInvite } from './services/group-links'
import { db } from './db'
import { ownMediaUrl } from './media-url'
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
import { nameForEmail } from './email-templates'
import { env } from './env'
import { getClientIp, rateLimit } from './rate-limit'
import { validateThemeSelection } from './theme-validation'
import { readNodCustomization } from './nod.types'

const contributeSchema = z.object({
  groupId: z.uuid(),
  messageBody: z.string().min(1).max(3000),
  summary: z.string().max(150).optional(),
  photoUrl: ownMediaUrl.optional(),
  audioUrl: ownMediaUrl.optional(),
  audioDurationSecs: z.number().int().min(1).max(60).optional(),
  customization: customizationSchema,
  giftProductId: z.uuid().optional(),
  chipInAmount: z.number().int().min(1).optional(),
  isAnonymous: z.boolean().optional(),
  // "Everyone brings their own": a promise that isn't a shop product (decision 2).
  ownGiftNote: z.string().max(280).optional(),
  // Rewrite the caller's existing card in place: the old card is only
  // replaced once the new one is saved.
  replaceExisting: z.boolean().optional(),
})

/** The caller's rows in a group, preferring one that already holds a card. */
function pickUserRow(rows: CandidateRow[]): CandidateRow | null {
  return rows.find((r) => r.nodId !== null) ?? rows[0] ?? null
}

/** Rows invited under this email that could be the same person. */
function findRowsByEmail(groupId: string, email: string | null | undefined): Promise<CandidateRow[]> {
  const hash = hashContributorEmail(email)
  if (!hash) return Promise.resolve([])
  return db
    .select({ id: groupNodContributors.id, nodId: groupNodContributors.nodId })
    .from(groupNodContributors)
    .where(
      and(
        eq(groupNodContributors.groupNodId, groupId),
        eq(groupNodContributors.contributorEmailHash, hash),
      ),
    )
}

/**
 * A card a guest signed with this email through the shared link (no account
 * then). Accounts verify their email, so the signed-in owner of that address
 * may edit it, which claims it (decision 7's "sign in to edit").
 */
async function findGuestCardByEmail(groupId: string, email: string | null | undefined) {
  const hash = hashContributorEmail(email)
  if (!hash) return null
  const [row] = await db
    .select({
      id: groupNodContributors.id,
      nodId: groupNodContributors.nodId,
      photoUrl: groupNodContributors.photoUrl,
      giftProductId: groupNodContributors.giftProductId,
      chipInAmount: groupNodContributors.chipInAmount,
      isAnonymous: groupNodContributors.isAnonymous,
      ownGiftNote: groupNodContributors.ownGiftNote,
    })
    .from(groupNodContributors)
    .where(
      and(
        eq(groupNodContributors.groupNodId, groupId),
        eq(groupNodContributors.contributorEmailHash, hash),
        isNull(groupNodContributors.userId),
        isNotNull(groupNodContributors.nodId),
      ),
    )
    .limit(1)
  return row ?? null
}

export const getGroupNodForContribute = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .union([z.uuid(), z.object({ groupId: z.uuid(), rewrite: z.boolean().optional() })])
      .parse(data),
  )
  .handler(async ({ data }) => {
    const groupId = typeof data === 'string' ? data : data.groupId
    const rewrite = typeof data === 'string' ? false : !!data.rewrite
    const session = await ensureSession()
    const userId = session.user.id

    const [group] = await db
      .select({
        id: groupNods.id,
        title: groupNods.title,
        inviteCode: groupNods.inviteCode,
        organizerId: groupNods.organizerId,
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
        customGiftItems: groupNods.customGiftItems,
        fundingAccountDetails: groupNods.fundingAccountDetails,
        coverDesignId: groupNods.coverDesignId,
        coverAccent: groupNods.coverAccent,
        coverFontId: groupNods.coverFontId,
        coverPhotoUrl: groupNods.coverPhotoUrl,
      })
      .from(groupNods)
      .where(
        and(eq(groupNods.id, groupId), ne(groupNods.status, 'deleted')),
      )

    if (!group) throw new Error('Group card not found')
    if (group.status !== 'draft')
      throw new Error('This card is no longer collecting signatures')

    const deadlinePassed = !!(
      group.submissionDeadline &&
      new Date() > new Date(group.submissionDeadline)
    )

    const existing = await db
      .select({
        nodId: groupNodContributors.nodId,
        photoUrl: groupNodContributors.photoUrl,
        giftProductId: groupNodContributors.giftProductId,
        chipInAmount: groupNodContributors.chipInAmount,
        isAnonymous: groupNodContributors.isAnonymous,
        ownGiftNote: groupNodContributors.ownGiftNote,
      })
      .from(groupNodContributors)
      .where(
        and(
          eq(groupNodContributors.groupNodId, groupId),
          eq(groupNodContributors.userId, userId),
        ),
      )

    // A card's id isn't an invitation: they organize it, or hold a seat (perhaps under their email).
    if (group.organizerId !== userId && existing.length === 0 && (await findRowsByEmail(groupId, session.user.email)).length === 0) {
      throw new Error('Group card not found')
    }

    const contributedRow =
      existing.find((r) => r.nodId !== null) ?? (await findGuestCardByEmail(groupId, session.user.email))

    if (contributedRow && !rewrite) throw new Error("You've already signed this card")
    if (!contributedRow && rewrite) throw new Error('There is no card to rewrite')

    // Rewriting: hand back the current card so the compose form starts from it.
    const existingCard = contributedRow ? await loadCardForRewrite(contributedRow) : null

    const [[recipient], lockedBg, lockedSw, collectiveGift, cover] = await Promise.all([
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
      resolveGroupCover(group),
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
      existingCard,
      cover,
    }
  })

async function loadCardForRewrite(row: {
  nodId: string | null
  photoUrl: string | null
  giftProductId: string | null
  chipInAmount: number | null
  isAnonymous: boolean
  ownGiftNote: string | null
}) {
  if (!row.nodId) return null
  const [[nod], gift] = await Promise.all([
    db
      .select({
        messageBody: nods.messageBody,
        summary: nods.summary,
        audioUrl: nods.audioUrl,
        audioDurationSecs: nods.audioDurationSecs,
        customization: nods.customization,
      })
      .from(nods)
      .where(eq(nods.id, row.nodId)),
    row.giftProductId
      ? db
          .select({
            id: products.id,
            name: products.name,
            basePrice: products.basePrice,
            salePrice: products.salePrice,
          })
          .from(products)
          .where(eq(products.id, row.giftProductId))
          .then(async (r) => {
            if (!r[0]) return null
            const [img] = await db.select({ imageUrl: productImages.imageUrl }).from(productImages)
              .where(and(eq(productImages.productId, r[0].id), eq(productImages.isPrimary, true)))
            // Group gifts are priced in NGN throughout the group flow.
            return { ...r[0], currencyCode: 'NGN', primaryImageUrl: img?.imageUrl ?? null }
          })
      : Promise.resolve(null),
  ])
  if (!nod) return null
  const customization = readNodCustomization(nod.customization)
  return {
    messageBody: nod.messageBody,
    summary: nod.summary,
    audioUrl: nod.audioUrl,
    audioDurationSecs: nod.audioDurationSecs,
    backgroundId: customization.backgroundId ?? null,
    swatchId: customization.swatchId ?? null,
    fontId: customization.fontId ?? null,
    photoUrl: row.photoUrl,
    chipInAmount: row.chipInAmount,
    isAnonymous: row.isAnonymous,
    ownGiftNote: row.ownGiftNote,
    gift,
  }
}

export const contributeToGroupNod = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => contributeSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id
    await validateThemeSelection(data.customization)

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

    const [userRows, emailRows] = await Promise.all([
      db
        .select({ id: groupNodContributors.id, nodId: groupNodContributors.nodId })
        .from(groupNodContributors)
        .where(
          and(
            eq(groupNodContributors.groupNodId, data.groupId),
            eq(groupNodContributors.userId, userId),
          ),
        ),
      findRowsByEmail(data.groupId, session.user.email),
    ])
    if (group.organizerId !== userId && userRows.length === 0 && emailRows.length === 0) {
      throw new Error('Group card not found')
    }
    const replacing = !!data.replaceExisting
    // Rewriting a card they signed as a guest before having an account.
    const guestCard = replacing && !userRows.some((r) => r.nodId) ? await findGuestCardByEmail(data.groupId, session.user.email) : null
    const userRow = guestCard ?? pickUserRow(userRows)

    if (replacing && !userRow?.nodId) throw new Error('There is no card to rewrite')

    const target = replacing
      ? ({ kind: 'update', rowId: userRow!.id } as const)
      : resolveContributionTarget({ userRow, emailRows })
    if (target.kind === 'already-contributed') {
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

    if (target.kind === 'update') {
      const claimed = await db
        .update(groupNodContributors)
        .set({
          nodId,
          userId,
          contributorEmail: session.user.email,
          contributorEmailHash: hashContributorEmail(session.user.email),
          photoUrl: data.photoUrl || null,
          giftProductId: data.giftProductId || null,
          chipInAmount: data.chipInAmount || null,
          isAnonymous: data.isAnonymous ?? false,
          ownGiftNote: data.ownGiftNote?.trim() || null,
          // A rewrite keeps the card's original lateness.
          ...(replacing ? {} : { isLate }),
          updatedAt: now,
        })
        .where(
          replacing
            ? eq(groupNodContributors.id, target.rowId)
            : and(eq(groupNodContributors.id, target.rowId), isNull(groupNodContributors.nodId)),
        )
        .returning({ id: groupNodContributors.id })

      if (claimed.length === 0) {
        await discardCard(nodId)
        throw new Error('You have already contributed')
      }

      // The row now points at the new card, so the old one can go.
      if (replacing && userRow?.nodId) await discardCard(userRow.nodId)
    } else {
      const [maxOrder] = await db
        .select({ max: max(groupNodContributors.displayOrder) })
        .from(groupNodContributors)
        .where(eq(groupNodContributors.groupNodId, data.groupId))

      await db.insert(groupNodContributors).values({
        groupNodId: data.groupId,
        userId,
        contributorName: session.user.name,
        contributorEmail: session.user.email,
        contributorEmailHash: hashContributorEmail(session.user.email),
        nodId,
        photoUrl: data.photoUrl || null,
        giftProductId: data.giftProductId || null,
        chipInAmount: data.chipInAmount || null,
        isAnonymous: data.isAnonymous ?? false,
        ownGiftNote: data.ownGiftNote?.trim() || null,
        isLate,
        isApproved: group.isOpen,
        displayOrder: (maxOrder?.max ?? 0) + 1,
        createdAt: now,
        updatedAt: now,
      })
    }

    if (!replacing) {
      notifyOrganizerOfContribution({
        groupId: data.groupId,
        organizerId: group.organizerId,
        title: group.title,
        contributorName: session.user.name,
        recipientName: null,
      }).catch(console.error)
    }

    return { nodId, room: await loadRoom(data.groupId) }
  })

const guestContributeSchema = z.object({
  inviteCode: z.string().min(1).max(64),
  contributorName: z.string().min(1).max(255),
  contributorEmail: z.string().max(255).optional(),
  messageBody: z.string().min(1).max(3000),
  summary: z.string().max(150).optional(),
  photoUrl: ownMediaUrl.optional(),
  audioUrl: ownMediaUrl.optional(),
  audioDurationSecs: z.number().int().min(1).max(60).optional(),
  customization: customizationSchema,
  giftProductId: z.uuid().optional(),
  chipInAmount: z.number().int().min(1).optional(),
  isAnonymous: z.boolean().optional(),
  ownGiftNote: z.string().max(280).optional(),
  // The invited row id on personal links from before people had their own code
  // (`?c=`), so the card fills that row instead of adding a second one.
  contributorId: z.uuid().optional(),
  // Edit the card already on that personal link's row (decision 7): the old
  // card is replaced only once the new one saves.
  replaceExisting: z.boolean().optional(),
})

export const getGroupNodByInviteForContribute = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .union([z.string().min(1).max(64), z.object({ inviteCode: z.string().min(1).max(64), contributorId: z.uuid().optional() })])
      .parse(data),
  )
  .handler(async ({ data }) => {
    const invite = typeof data === 'string' ? await resolveInvite(data) : await resolveInvite(data.inviteCode, data.contributorId)
    if (!invite) return null
    const { contributorId } = invite
    const session = await getSession()
    const userId = session?.user.id ?? null

    const [group] = await db
      .select({
        id: groupNods.id,
        title: groupNods.title,
        // To pass the card on after signing. A personal code would hand over their own card.
        inviteCode: groupNods.inviteCode,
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
        customGiftItems: groupNods.customGiftItems,
        fundingAccountDetails: groupNods.fundingAccountDetails,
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

    // A personal invite link: greet them by the name they were invited under.
    // A row that already holds a card means this link was already used.
    // A row that already holds a card means they signed through this link
    // before: reopen that card for editing (decision 7: the personal link is
    // the key, so anyone holding it can edit).
    let invitee: { contributorId: string; name: string } | null = null
    let existingCard: Awaited<ReturnType<typeof loadCardForRewrite>> = null
    if (contributorId) {
      const [row] = await db
        .select({
          id: groupNodContributors.id,
          name: groupNodContributors.contributorName,
          nodId: groupNodContributors.nodId,
          photoUrl: groupNodContributors.photoUrl,
          giftProductId: groupNodContributors.giftProductId,
          chipInAmount: groupNodContributors.chipInAmount,
          isAnonymous: groupNodContributors.isAnonymous,
          ownGiftNote: groupNodContributors.ownGiftNote,
        })
        .from(groupNodContributors)
        .where(and(eq(groupNodContributors.id, contributorId), eq(groupNodContributors.groupNodId, group.id)))
      if (row) {
        invitee = { contributorId: row.id, name: row.name }
        if (row.nodId) existingCard = await loadCardForRewrite(row)
      }
    }

    const [[recipient], lockedBg, lockedSw, collectiveGift, cover] = await Promise.all([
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
      resolveGroupCover(group),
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
      invitee,
      existingCard,
      lockedBackground: lockedBg,
      lockedSwatch: lockedSw,
      collectiveGift,
      totalPledged,
      cover,
    }
  })

export const contributeToGroupNodViaInvite = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => guestContributeSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await getSession()
    const userId = session?.user.id ?? null
    await validateThemeSelection(data.customization)

    const invite = await resolveInvite(data.inviteCode, data.contributorId)
    const [group] = invite
      ? await db
          .select({
            id: groupNods.id,
            organizerId: groupNods.organizerId,
            title: groupNods.title,
            status: groupNods.status,
            isOpen: groupNods.isOpen,
            submissionDeadline: groupNods.submissionDeadline,
          })
          .from(groupNods)
          .where(and(eq(groupNods.id, invite.groupId), ne(groupNods.status, 'deleted')))
      : []

    assertAcceptingContributions(group)

    if (!userId) {
      const headers = getRequestHeaders() as unknown as Record<string, string>
      const ip = getClientIp(headers)
      const rl = await rateLimit({ name: 'anon-contribute', key: ip, limit: 10, windowMs: 15 * 60_000 })
      if (!rl.ok) throw new Error('Too many contributions, please try again later')
    }

    const email = data.contributorEmail?.trim() || session?.user.email || null
    const [[invitedRow], userRows, emailRows] = await Promise.all([
      invite?.contributorId
        ? db
            .select({ id: groupNodContributors.id, nodId: groupNodContributors.nodId })
            .from(groupNodContributors)
            .where(
              and(
                eq(groupNodContributors.id, invite.contributorId),
                eq(groupNodContributors.groupNodId, group.id),
              ),
            )
        : Promise.resolve([]),
      userId
        ? db
            .select({ id: groupNodContributors.id, nodId: groupNodContributors.nodId })
            .from(groupNodContributors)
            .where(
              and(
                eq(groupNodContributors.groupNodId, group.id),
                eq(groupNodContributors.userId, userId),
              ),
            )
        : Promise.resolve([]),
      findRowsByEmail(group.id, email),
    ])

    const replacing = !!data.replaceExisting
    if (replacing && !invitedRow?.nodId) throw new Error('There is no card to edit')

    const target = replacing
      ? ({ kind: 'update', rowId: invitedRow!.id } as const)
      : resolveContributionTarget({
          invitedRow: invitedRow ?? null,
          userRow: pickUserRow(userRows),
          emailRows,
        })
    if (target.kind === 'already-contributed') {
      throw new Error("You've already signed this card")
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
    const cardFields = {
      nodId,
      contributorName: data.contributorName,
      photoUrl: data.photoUrl || null,
      giftProductId: data.giftProductId || null,
      chipInAmount: data.chipInAmount || null,
      isAnonymous: data.isAnonymous ?? false,
      ownGiftNote: data.ownGiftNote?.trim() || null,
    }

    if (target.kind === 'update') {
      // Fill the invited row. Keep its stored contact unless a new email was given.
      const claimed = await db
        .update(groupNodContributors)
        .set({
          ...cardFields,
          // An edit keeps the card's original lateness.
          ...(replacing ? {} : { isLate }),
          ...(userId ? { userId } : {}),
          ...(email ? { contributorEmail: email, contributorEmailHash: hashContributorEmail(email) } : {}),
          updatedAt: now,
        })
        .where(
          replacing
            ? and(eq(groupNodContributors.id, target.rowId), eq(groupNodContributors.nodId, invitedRow!.nodId!))
            : and(eq(groupNodContributors.id, target.rowId), isNull(groupNodContributors.nodId)),
        )
        .returning({ id: groupNodContributors.id })

      if (claimed.length === 0) {
        await discardCard(nodId)
        throw new Error("You've already signed this card")
      }
      // The row now points at the new card, so the old one can go.
      if (replacing) await discardCard(invitedRow!.nodId!)
    } else {
      const [maxOrder] = await db
        .select({ max: max(groupNodContributors.displayOrder) })
        .from(groupNodContributors)
        .where(eq(groupNodContributors.groupNodId, group.id))

      await db.insert(groupNodContributors).values({
        groupNodId: group.id,
        userId,
        ...cardFields,
        isLate,
        contributorEmail: email,
        contributorEmailHash: hashContributorEmail(email),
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

    if (!replacing) {
      notifyOrganizerOfContribution({
        groupId: group.id,
        organizerId: group.organizerId,
        title: group.title,
        contributorName: data.contributorName,
        recipientName: recipient?.recipientName ?? null,
      }).catch(console.error)
    }

    return { nodId, recipientName: recipient?.recipientName ?? null, room: await loadRoom(group.id) }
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

    // Delete the contributor row first — it holds the FK to the nod
    // (group_nod_contributors.nod_id → nods.id is NO ACTION), so removing the
    // nod before its referencing row violates the constraint.
    await db.delete(groupNodContributors).where(eq(groupNodContributors.id, contributorId))
    if (contributor.nodId) {
      await db.delete(nods).where(eq(nods.id, contributor.nodId))
    }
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

/** Delete a card no roster row points at. Best effort: an orphaned card is never listed. */
/**
 * Who has signed so far, for the after-signing screen (F8). Contributors can
 * be guests, so it carries only what the public invite page shows (B10).
 */
async function loadRoom(groupId: string) {
  const rows = await db
    .select({
      contributorName: groupNodContributors.contributorName,
      photoUrl: groupNodContributors.photoUrl,
      nodId: groupNodContributors.nodId,
      userId: groupNodContributors.userId,
      isAnonymous: groupNodContributors.isAnonymous,
    })
    .from(groupNodContributors)
    .where(eq(groupNodContributors.groupNodId, groupId))
    .orderBy(asc(groupNodContributors.displayOrder))
  return {
    signerNames: publicSignerNames(rows, 4),
    signedCount: rows.filter((r) => r.nodId !== null).length,
  }
}

async function discardCard(nodId: string) {
  await db.delete(nods).where(eq(nods.id, nodId)).catch((e) => {
    console.error('[group-contributions] could not delete card', nodId, e)
  })
}

/* ─── Guards ───────────────────────────────────────────────────────────── */

function assertAcceptingContributions(
  group: { status: string | null } | undefined,
) {
  if (!group) throw new Error('Group card not found')
  if (group.status !== 'draft')
    throw new Error('This card is no longer collecting signatures')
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

  if (!group) throw new Error('Group card not found')
  if (group.organizerId !== userId) throw new Error('Not authorized')
  return group
}

/* ─── Email Notifications ──────────────────────────────────────────────── */

async function notifyOrganizerOfContribution(typed: {
  groupId: string
  organizerId: string
  title: string | null
  contributorName: string
  recipientName: string | null
}) {
  const ctx = {
    ...typed,
    title: nameForEmail(typed.title ?? ''),
    contributorName: nameForEmail(typed.contributorName),
    recipientName: nameForEmail(typed.recipientName ?? ''),
  }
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
<body style="margin:0;padding:0;background-color:#f5f5f4;font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:40px 20px;">
    <tr><td align="center">
      <table width="480" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:16px;overflow:hidden;">
        <tr><td style="padding:32px;">
          <p style="margin:0;font-size:15px;line-height:1.6;color:#44403c;">
            Hi ${escapeHtml(organizer.name || 'there')},<br><br>
            <strong>${escapeHtml(ctx.contributorName)}</strong> just signed your group card${ctx.recipientName ? ` for ${escapeHtml(ctx.recipientName)}` : ''}${ctx.title ? ` "${escapeHtml(ctx.title)}"` : ''}.
          </p>
          <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:24px;">
            <tr><td align="center">
              <a href="${manageUrl}" style="display:inline-block;background:#e8614d;color:#ffffff;font-size:14px;font-weight:600;padding:10px 28px;border-radius:999px;text-decoration:none;">
                See the card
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
    subject: `${ctx.contributorName} signed your group card`,
    html,
    text: `${ctx.contributorName} just signed your group card. See it at: ${manageUrl}`,
  }).catch(console.error)
}
