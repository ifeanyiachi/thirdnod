import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, count, eq, inArray, isNotNull, isNull, or } from 'drizzle-orm'
import { db } from './db'
import { rateLimit, rateLimitByHeaders } from './rate-limit'
import { groupNods, groupNodContributors, nodReactions, nodRecipients } from './db/schema'
import { isRevealEmoji } from './group-reveal'
import { currentVisitor, guestKeySchema, type Visitor } from './visitor'
import { ADDRESS_LOCKED } from './group-reveal'
import { ensureSession } from './auth.functions'
import { isRecipientOf } from './services/group-links'
import { notifyContributorsOfThanks, notifyOrganizerOfAddressRequest, notifyOrganizerOfGiftAddress } from './services/email-dispatch'

/**
 * The recipient's side of a sent group card (Phase 6, B7). Anyone who can open
 * the page can react to a nod, with or without an account; a guest is told apart
 * by a random key their browser keeps, and only its hash is stored. Thanking
 * everyone and giving an address need the key in the recipient's own link.
 */

async function limit(name: string, max: number, windowMs: number) {
  const { ok } = await rateLimitByHeaders(getRequestHeaders(), { name, limit: max, windowMs })
  if (!ok) throw new Error('Too many requests, try again in a minute')
}

/** The approved cards' nod ids of a sent group; empty if it isn't sent. */
async function publishedNodIds(groupId: string): Promise<string[]> {
  const rows = await db
    .select({ nodId: groupNodContributors.nodId })
    .from(groupNodContributors)
    .innerJoin(groupNods, eq(groupNods.id, groupNodContributors.groupNodId))
    .where(
      and(
        eq(groupNods.id, groupId),
        eq(groupNods.status, 'published'),
        eq(groupNodContributors.isApproved, true),
        isNotNull(groupNodContributors.nodId),
      ),
    )
  return rows.map((r) => r.nodId!)
}

export type RevealReaction = { emoji: string; count: number; mine: boolean }

/** Reaction counts per card, flagging the ones this user or guest left. */
async function reactionsFor(
  nodIds: string[],
  who: Visitor | null,
): Promise<Record<string, RevealReaction[]>> {
  const [rows, mineRows] = await Promise.all([
    db
      .select({ nodId: nodReactions.nodId, emoji: nodReactions.emoji, count: count() })
      .from(nodReactions)
      .where(inArray(nodReactions.nodId, nodIds))
      .groupBy(nodReactions.nodId, nodReactions.emoji),
    who
      ? db
          .select({ nodId: nodReactions.nodId, emoji: nodReactions.emoji })
          .from(nodReactions)
          .where(
            and(
              inArray(nodReactions.nodId, nodIds),
              who.userId !== null ? eq(nodReactions.userId, who.userId) : eq(nodReactions.guestKey, who.guestKey),
            ),
          )
      : Promise.resolve([]),
  ])
  const mine = new Set(mineRows.map((r) => `${r.nodId}:${r.emoji}`))
  const reactions: Record<string, RevealReaction[]> = {}
  for (const r of rows) {
    ;(reactions[r.nodId] ??= []).push({ emoji: r.emoji, count: Number(r.count), mine: mine.has(`${r.nodId}:${r.emoji}`) })
  }
  return reactions
}

export const getRevealInteractions = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z.object({ groupId: z.uuid(), guestKey: guestKeySchema.optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    await limit('group-reveal-read', 60, 60_000)
    const nodIds = await publishedNodIds(data.groupId)
    if (nodIds.length === 0) return { reactions: {} as Record<string, RevealReaction[]>, thankYouNote: null }

    const who = await currentVisitor(data.guestKey).catch(() => null)
    const [reactions, [group]] = await Promise.all([
      reactionsFor(nodIds, who),
      db.select({ thankYouNote: groupNods.thankYouNote }).from(groupNods).where(eq(groupNods.id, data.groupId)),
    ])
    return { reactions, thankYouNote: group?.thankYouNote ?? null }
  })

export const toggleRevealReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({ groupId: z.uuid(), nodId: z.uuid(), emoji: z.string().max(10), guestKey: guestKeySchema.optional() })
      .parse(data),
  )
  .handler(async ({ data }) => {
    if (!isRevealEmoji(data.emoji)) throw new Error('Invalid reaction')
    await limit('group-reveal-react', 60, 60_000)
    const nodIds = await publishedNodIds(data.groupId)
    if (!nodIds.includes(data.nodId)) throw new Error('Card not found')

    const who = await currentVisitor(data.guestKey)
    const mineWhere = and(
      eq(nodReactions.nodId, data.nodId),
      eq(nodReactions.emoji, data.emoji),
      who.userId !== null ? eq(nodReactions.userId, who.userId) : eq(nodReactions.guestKey, who.guestKey),
    )

    const removed = await db.delete(nodReactions).where(mineWhere).returning({ id: nodReactions.id })
    if (removed.length === 0) {
      await db
        .insert(nodReactions)
        .values({ nodId: data.nodId, emoji: data.emoji, userId: who.userId, guestKey: who.guestKey })
        .onConflictDoNothing()
    }
    // The card's real state, so the page can't drift from what's stored.
    const reactions = await reactionsFor([data.nodId], who)
    return { reactions: reactions[data.nodId] ?? [] }
  })

export const thankEveryone = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z.object({ groupId: z.uuid(), recipientKey: z.string().max(64), note: z.string().trim().min(1).max(1000) }).parse(data),
  )
  .handler(async ({ data }) => {
    if (!(await isRecipientOf(data.groupId, data.recipientKey))) throw new Error('Card not found')
    await limit('group-reveal-thanks', 5, 10 * 60_000)
    const updated = await db
      .update(groupNods)
      .set({ thankYouNote: data.note, thankedAt: new Date() })
      .where(and(eq(groupNods.id, data.groupId), eq(groupNods.status, 'published')))
      .returning({ id: groupNods.id })
    if (updated.length === 0) throw new Error('Card not found')
    try {
      await notifyContributorsOfThanks(data.groupId, data.note)
    } catch (error) {
      // A mail transport problem must not make the recipient's thank-you fail.
      console.error('Failed to notify group-card contributors of thanks', error)
    }
    return { thankYouNote: data.note }
  })

/**
 * Where the recipient wants their gifts sent. Only the organizer sees it, on their dashboard; an email
 * tells them it's there. Saved once: anyone holding the link could otherwise send the gifts elsewhere,
 * so a change needs the organizer (`allowAddressChange`).
 */
export const saveGiftAddress = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z.object({ groupId: z.uuid(), recipientKey: z.string().max(64), address: z.string().trim().min(5).max(500) }).parse(data),
  )
  .handler(async ({ data }) => {
    if (!(await isRecipientOf(data.groupId, data.recipientKey))) throw new Error('Card not found')
    await limit('group-reveal-address', 10, 10 * 60_000)
    if ((await publishedNodIds(data.groupId)).length === 0) throw new Error('Card not found')
    const [before] = await db
      .select({ deliveryAddress: nodRecipients.deliveryAddress })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, data.groupId))
    const previous = (before?.deliveryAddress as { address?: string } | null | undefined)?.address
    if (previous === data.address) return { saved: true }

    const saved = await db
      .update(nodRecipients)
      .set({ deliveryAddress: { address: data.address, state: '', country: '' }, addressChangeAllowed: false, updatedAt: new Date() })
      .where(
        and(
          eq(nodRecipients.groupNodId, data.groupId),
          or(isNull(nodRecipients.deliveryAddress), eq(nodRecipients.addressChangeAllowed, true)),
        ),
      )
      .returning({ id: nodRecipients.id })
    if (saved.length === 0) throw new Error(ADDRESS_LOCKED)
    try {
      await notifyOrganizerOfGiftAddress(data.groupId, !!previous)
    } catch (error) {
      // The address is saved and on the dashboard, so a mail problem must not make this fail.
      console.error('Failed to email the organizer about a gift address', error)
    }
    return { saved: true }
  })

/** The recipient asks the organizer to let them change a saved address. */
export const requestAddressChange = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.object({ groupId: z.uuid(), recipientKey: z.string().max(64) }).parse(data))
  .handler(async ({ data }) => {
    if (!(await isRecipientOf(data.groupId, data.recipientKey))) throw new Error('Card not found')
    if ((await publishedNodIds(data.groupId)).length === 0) throw new Error('Card not found')
    const [recipient] = await db
      .select({ deliveryAddress: nodRecipients.deliveryAddress, addressChangeAllowed: nodRecipients.addressChangeAllowed })
      .from(nodRecipients)
      .where(eq(nodRecipients.groupNodId, data.groupId))
    // Nothing to ask for: they can save one already.
    if (!recipient?.deliveryAddress || recipient.addressChangeAllowed) return { allowed: true }

    const { ok } = await rateLimit({ name: 'group-address-request', key: data.groupId, limit: 3, windowMs: 24 * 60 * 60_000 })
    if (!ok) throw new Error('Too many requests, try again tomorrow')
    await notifyOrganizerOfAddressRequest(data.groupId)
    return { allowed: false }
  })

/** The organizer lets the recipient change their address once. */
export const allowAddressChange = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => z.uuid().parse(data))
  .handler(async ({ data: groupId }) => {
    const session = await ensureSession()
    const [group] = await db
      .select({ id: groupNods.id })
      .from(groupNods)
      .where(and(eq(groupNods.id, groupId), eq(groupNods.organizerId, session.user.id), eq(groupNods.status, 'published')))
    if (!group) throw new Error('Not authorized')
    const allowed = await db
      .update(nodRecipients)
      .set({ addressChangeAllowed: true, updatedAt: new Date() })
      .where(and(eq(nodRecipients.groupNodId, groupId), isNotNull(nodRecipients.deliveryAddress)))
      .returning({ id: nodRecipients.id })
    if (allowed.length === 0) throw new Error('There is no address to change')
    return { success: true }
  })
