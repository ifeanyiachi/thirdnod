import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, inArray } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  groupNods,
  groupNodContributors,
  nods,
  nodRecipients,
  products,
  productImages,
  users,
} from './db/schema'
import { scheduleEventIfNotExists } from './event-queue'
import { sendProblem } from './group-send'
import { whatsappReminderUrl } from './group-invite-links'
import { ANONYMOUS_SIGNER } from './group-invite-public'
import { claimEmail } from './services/email-limits'
import { queueWhatsApp } from './services/whatsapp-dispatch'
import { countSendableCards, publishGroup } from './services/group-send'
import { resolveOccasionKey } from './occasions'
import { resolveGroupCover } from './services/group-cover'
import { giftLabel } from './group-gift-payload'
import { resolveCardStyles } from './services/group-card-style'
import { resolveRecipientGifts, type RecipientGift } from './services/group-gifts'
import { isRecipientKey } from './recipient-link'
import { findGroupByCode } from './services/group-links'

const sendSchema = z.object({
  groupId: z.uuid(),
  when: z.enum(['now', 'scheduled']),
  delivery: z.enum(['email', 'whatsapp', 'link']),
  /** ISO instant, for `when: 'scheduled'`. */
  scheduledAt: z.string().max(40).optional(),
  // Contact entered in the Send sheet; saved on the recipient before sending.
  recipientEmail: z.string().max(255).optional(),
  recipientPhone: z.string().max(30).optional(),
})

/**
 * Send a group card now or at a set time (Phase 5, B8 + B2). There is no other
 * way to publish: the Send sheet is the only caller, and the server refuses a
 * send with no way to reach the recipient unless the organizer chose to share
 * the link themselves.
 */
export const sendGroupCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => sendSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const [group] = await db
      .select({ organizerId: groupNods.organizerId, status: groupNods.status })
      .from(groupNods)
      .where(eq(groupNods.id, data.groupId))
    if (!group) throw new Error('Group card not found')
    if (group.organizerId !== session.user.id) throw new Error('Not authorized')
    if (group.status !== 'draft') throw new Error('This card has already been sent')

    const [recipient] = await db
      .select({ recipientName: nodRecipients.recipientName, email: nodRecipients.email, phoneNumber: nodRecipients.phoneNumber })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, data.groupId))

    const email = data.recipientEmail?.trim() || recipient?.email || null
    const phone = data.recipientPhone?.trim() || recipient?.phoneNumber || null
    const problem = sendProblem({ when: data.when, delivery: data.delivery, email, phone, scheduledAt: data.scheduledAt })
    if (problem) throw new Error(problem)

    if ((await countSendableCards(data.groupId)) === 0) {
      throw new Error('Add at least one card before sending')
    }

    // Keep what the organizer typed, so the dashboard and a later send have it.
    const contact: { email?: string; phoneNumber?: string } = {}
    if (data.recipientEmail?.trim()) contact.email = data.recipientEmail.trim()
    if (data.recipientPhone?.trim()) contact.phoneNumber = data.recipientPhone.trim()
    if (Object.keys(contact).length > 0) {
      await db.update(nodRecipients).set(contact).where(eq(nodRecipients.groupNodId, data.groupId))
    }

    if (data.when === 'scheduled') {
      const scheduledAt = new Date(data.scheduledAt!)
      // Queue the event before saving the time, so a card is never scheduled without
      // one. One event per scheduled time; an event left from an earlier time does nothing.
      await scheduleEventIfNotExists('group_scheduled_send', scheduledAt, { groupId: data.groupId }, `${data.groupId}:${scheduledAt.toISOString()}`)
      await db
        .update(groupNods)
        .set({ scheduledPublishAt: scheduledAt, updatedAt: new Date() })
        .where(and(eq(groupNods.id, data.groupId), eq(groupNods.status, 'draft')))
      return { status: 'scheduled' as const, scheduledAt: scheduledAt.toISOString(), revealUrl: null, whatsappUrl: null, whatsApp: null, emailed: false, emailLimited: false }
    }

    const emailLimited = data.delivery === 'email' && !(await claimEmail(session.user.id, 'nod', email!))
    const sent = await publishGroup(data.groupId, {
      organizerName: session.user.name,
      emailRecipient: data.delivery === 'email' && !emailLimited,
    })
    if (!sent) throw new Error('This card has already been sent')

    const whatsApp =
      data.delivery === 'whatsapp' ? await queueWhatsApp({ groupNodId: data.groupId }, { phone, senderId: session.user.id }) : null

    const revealUrl = sent.recipientUrl
    const name = recipient?.recipientName ?? 'you'
    const whatsappUrl =
      data.delivery === 'whatsapp' && whatsApp !== 'sending'
        ? whatsappReminderUrl(phone, `${name}, a few of us made you something. Open it here: ${revealUrl}`)
        : null
    return { status: 'sent' as const, scheduledAt: null, revealUrl, whatsappUrl, whatsApp, emailed: sent.emailed, emailLimited }
  })

/** Stop a scheduled send; the card stays open for signing. */
export const cancelScheduledSend = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const cancelled = await db
      .update(groupNods)
      .set({ scheduledPublishAt: null, updatedAt: new Date() })
      .where(
        and(eq(groupNods.id, groupId), eq(groupNods.organizerId, session.user.id), eq(groupNods.status, 'draft')),
      )
      .returning({ id: groupNods.id })
    if (cancelled.length === 0) throw new Error('This card has already been sent')
    return { success: true }
  })

async function loadGroupCardView(groupId: string, status: 'draft' | 'published') {
    const [group] = await db
      .select({
        id: groupNods.id,
        organizerId: groupNods.organizerId,
        title: groupNods.title,
        description: groupNods.description,
        occasion: groupNods.occasion,
        customGiftItems: groupNods.customGiftItems,
        publishedAt: groupNods.publishedAt,
        giftMode: groupNods.giftMode,
        collectiveGiftId: groupNods.collectiveGiftId,
        collectiveGiftTarget: groupNods.collectiveGiftTarget,
        coverDesignId: groupNods.coverDesignId,
        coverAccent: groupNods.coverAccent,
        coverFontId: groupNods.coverFontId,
        coverPhotoUrl: groupNods.coverPhotoUrl,
        status: groupNods.status,
        recipientCode: groupNods.recipientCode,
      })
      .from(groupNods)
      .where(
        and(eq(groupNods.id, groupId), eq(groupNods.status, status)),
      )

    if (!group) return null

    const [[recipient], [organizer]] = await Promise.all([
      db
        .select({ recipientName: nodRecipients.recipientName })
        .from(nodRecipients)
        .where(eq(nodRecipients.groupNodId, groupId)),
      db
        .select({ name: users.name, displayName: users.displayName })
        .from(users)
        .where(eq(users.id, group.organizerId)),
    ])

    const contributorRows = await db
      .select({
        id: groupNodContributors.id,
        userId: groupNodContributors.userId,
        contributorName: groupNodContributors.contributorName,
        nodId: groupNodContributors.nodId,
        photoUrl: groupNodContributors.photoUrl,
        giftProductId: groupNodContributors.giftProductId,
        ownGiftNote: groupNodContributors.ownGiftNote,
        displayOrder: groupNodContributors.displayOrder,
        isAnonymous: groupNodContributors.isAnonymous,
        avatarUrl: users.image,
      })
      .from(groupNodContributors)
      .leftJoin(users, eq(users.id, groupNodContributors.userId))
      .where(
        and(
          eq(groupNodContributors.groupNodId, groupId),
          eq(groupNodContributors.isApproved, true),
        ),
      )
      .orderBy(asc(groupNodContributors.displayOrder))

    // The organizer's own card opens the reveal ("the first card"); everyone
    // else follows in their arranged display order. Stable within each group.
    const contributors = [...contributorRows].sort((a, b) => {
      const ao = a.userId === group.organizerId ? 0 : 1
      const bo = b.userId === group.organizerId ? 0 : 1
      if (ao !== bo) return ao - bo
      return (a.displayOrder ?? 0) - (b.displayOrder ?? 0)
    })

    const nodIds = contributors.map((c) => c.nodId).filter(Boolean) as string[]

    const allNods = nodIds.length
      ? await db
          .select({
            id: nods.id,
            messageBody: nods.messageBody,
            summary: nods.summary,
            audioUrl: nods.audioUrl,
            audioDurationSecs: nods.audioDurationSecs,
            customization: nods.customization,
            isCoverCard: nods.isCoverCard,
          })
          .from(nods)
          .where(inArray(nods.id, nodIds))
      : []

    const nodMap = new Map(allNods.map((n) => [n.id, n]))

    const styles = await resolveCardStyles(allNods)

    const giftProductIds = contributors.map((c) => c.giftProductId).filter(Boolean) as string[]
    const giftMap = new Map<string, { name: string; imageUrl: string | null }>()
    if (giftProductIds.length) {
      const [giftRows, giftImageRows] = await Promise.all([
        db
          .select({ id: products.id, name: products.name })
          .from(products)
          .where(inArray(products.id, giftProductIds)),
        db
          .select({ productId: productImages.productId, imageUrl: productImages.imageUrl })
          .from(productImages)
          .where(and(inArray(productImages.productId, giftProductIds), eq(productImages.isPrimary, true))),
      ])
      const giftImageMap = new Map(giftImageRows.map((r) => [r.productId, r.imageUrl]))
      for (const g of giftRows) {
        giftMap.set(g.id, { name: g.name, imageUrl: giftImageMap.get(g.id) ?? null })
      }
    }

    const cards = contributors
      .filter((c) => c.nodId)
      .map((c) => {
        const nod = nodMap.get(c.nodId!)
        if (!nod) return null
        const style = styles.get(nod.id)
        return {
          nodId: nod.id,
          contributorName: c.isAnonymous ? ANONYMOUS_SIGNER : c.contributorName,
          avatarUrl: c.isAnonymous ? null : c.avatarUrl,
          photoUrl: c.photoUrl,
          messageBody: nod.messageBody,
          summary: nod.summary,
          audioUrl: nod.audioUrl,
          audioDurationSecs: nod.audioDurationSecs,
          isCoverCard: nod.isCoverCard,
          background: style?.background ?? null,
          swatch: style?.swatch ?? null,
          font: style?.font ?? null,
          gift: c.giftProductId ? giftMap.get(c.giftProductId) ?? null : null,
          ownGiftNote: c.ownGiftNote,
        }
      })

    const validCards = cards.filter(Boolean) as NonNullable<(typeof cards)[number]>[]

    let collectiveGift: { name: string; imageUrl: string | null; note: string | null; target: number | null } | null = null
    if (group.giftMode === 'collective' && group.collectiveGiftId) {
      const [product] = await db
        .select({ id: products.id, name: products.name })
        .from(products)
        .where(eq(products.id, group.collectiveGiftId))
      if (product) {
        const [img] = await db
          .select({ imageUrl: productImages.imageUrl })
          .from(productImages)
          .where(and(eq(productImages.productId, product.id), eq(productImages.isPrimary, true)))
        collectiveGift = { name: product.name, imageUrl: img?.imageUrl ?? null, note: null, target: group.collectiveGiftTarget }
      }
    } else if (group.giftMode === 'collective' && group.customGiftItems?.length) {
      // Several gifts, or a custom one: the first stands for the pool, named with how many more.
      const [item] = group.customGiftItems
      collectiveGift = { name: giftLabel(group.customGiftItems)!, imageUrl: item!.imageUrl ?? null, note: item!.description ?? null, target: group.collectiveGiftTarget }
    }

    let totalPledged = 0
    if (group.giftMode === 'collective') {
      const pledgeRows = await db
        .select({ chipInAmount: groupNodContributors.chipInAmount })
        .from(groupNodContributors)
        .where(
          and(
            eq(groupNodContributors.groupNodId, groupId),
            eq(groupNodContributors.isApproved, true),
          ),
        )
      totalPledged = pledgeRows.reduce((sum, r) => sum + (r.chipInAmount ?? 0), 0)
    }

    return {
      group,
      occasion: resolveOccasionKey(group.occasion),
      recipientName: recipient?.recipientName ?? null,
      organizerName: organizer?.displayName || organizer?.name || null,
      // Only that a gift exists is shown publicly.
      hasGift: (group.giftMode != null && group.giftMode !== 'none') || validCards.some((c) => c.gift || c.ownGiftNote),
      cards: validCards,
      collectiveGift,
      totalPledged,
      cover: await resolveGroupCover(group),
    }
}

/** What the envelope draws. Gifts are filled in only for the recipient's side of it. */
function toEnvelope(
  view: NonNullable<Awaited<ReturnType<typeof loadGroupCardView>>>,
  side: { isRecipient: boolean; gifts: RecipientGift[]; addressSaved: boolean; addressChangeAllowed: boolean },
) {
  return {
    id: view.group.id,
    title: view.group.title,
    description: view.group.description,
    occasion: view.occasion,
    recipientName: view.recipientName,
    organizerName: view.organizerName,
    cover: view.cover,
    hasGift: view.hasGift,
    cards: view.cards.map(({ gift: _gift, ownGiftNote: _ownGiftNote, ...card }) => card),
    ...side,
  }
}

/**
 * A sent card's public page. Anyone can open it, so it only says that a gift exists; what the
 * gifts are goes to the recipient alone. Opened by its public code (/c/), by the recipient's own
 * (/g/), or by id on links from before there were codes, where `recipientKey` marks the recipient.
 */
export const getPublishedGroupNod = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z
      .union([
        z.object({ recipientCode: z.string().min(1).max(64) }),
        z.object({ publicCode: z.string().min(1).max(64) }),
        z.object({ groupId: z.uuid(), recipientKey: z.string().max(64).optional() }),
      ])
      .parse(data),
  )
  .handler(async ({ data }) => {
    const groupId =
      'recipientCode' in data
        ? await findGroupByCode('recipient', data.recipientCode)
        : 'publicCode' in data
          ? await findGroupByCode('public', data.publicCode)
          : data.groupId
    if (!groupId) return null
    const view = await loadGroupCardView(groupId, 'published')
    if (!view) return null

    const isRecipient =
      'recipientCode' in data ||
      // A card with a code is only opened by it, so a leaked link can be replaced.
      ('groupId' in data && view.group.recipientCode === null && isRecipientKey(groupId, data.recipientKey))
    const [gifts, [recipient]] = isRecipient
      ? await Promise.all([
          resolveRecipientGifts(groupId),
          db
            .select({ deliveryAddress: nodRecipients.deliveryAddress, addressChangeAllowed: nodRecipients.addressChangeAllowed })
            .from(nodRecipients)
            .where(eq(nodRecipients.groupNodId, groupId)),
        ])
      : [[], []]

    // Only that there is an address: a forwarded link shouldn't give away where they live.
    return toEnvelope(view, {
      isRecipient,
      gifts,
      addressSaved: !!recipient?.deliveryAddress,
      addressChangeAllowed: !!recipient?.addressChangeAllowed,
    })
  })

/**
 * The organizer's read-only view of a draft: the envelope as its recipient
 * will open it, gifts included. Drafts never pass through a public
 * loader: the organizer check happens before the view is assembled.
 */
export const getGroupNodPreview = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const [group] = await db
      .select({ organizerId: groupNods.organizerId })
      .from(groupNods)
      .where(and(eq(groupNods.id, groupId), eq(groupNods.status, 'draft')))

    if (!group || group.organizerId !== session.user.id) return null
    const [view, gifts] = await Promise.all([loadGroupCardView(groupId, 'draft'), resolveRecipientGifts(groupId)])
    return view && toEnvelope(view, { isRecipient: true, gifts, addressSaved: false, addressChangeAllowed: false })
  })
