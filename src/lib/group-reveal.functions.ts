import { createHash } from 'node:crypto'
import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { and, count, eq, inArray, isNotNull } from 'drizzle-orm'
import { getSession } from './auth.functions'
import { db } from './db'
import { rateLimitByHeaders } from './rate-limit'
import { groupNods, groupNodContributors, nodReactions } from './db/schema'
import { GUEST_KEY_PATTERN, isRevealEmoji } from './group-reveal'
import { notifyContributorsOfThanks } from './services/email-dispatch'

/**
 * The recipient's side of a sent group card (Phase 6, B7). The reveal link
 * (`/n/group/{groupId}`) is the permission: anyone holding it can react and
 * thank, with or without an account. A guest is told apart by a random key
 * their browser keeps; only its hash is stored.
 */

const guestKeySchema = z.string().regex(GUEST_KEY_PATTERN)

function hashGuestKey(key: string): string {
  return createHash('sha256').update(key).digest('hex')
}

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

/** Who is reacting: the signed-in user, else the guest's hashed key. */
async function reactor(guestKey: string | undefined) {
  const session = await getSession()
  if (session) return { userId: session.user.id, guestKey: null }
  if (!guestKey) throw new Error('Missing guest key')
  return { userId: null, guestKey: hashGuestKey(guestKey) }
}

export type RevealReaction = { emoji: string; count: number; mine: boolean }

/** Reaction counts per card, flagging the ones this user or guest left. */
async function reactionsFor(
  nodIds: string[],
  who: { userId: string | null; guestKey: string | null } | null,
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
              who.userId ? eq(nodReactions.userId, who.userId) : eq(nodReactions.guestKey, who.guestKey!),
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

    const who = await reactor(data.guestKey).catch(() => null)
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

    const who = await reactor(data.guestKey)
    const mineWhere = and(
      eq(nodReactions.nodId, data.nodId),
      eq(nodReactions.emoji, data.emoji),
      who.userId ? eq(nodReactions.userId, who.userId) : eq(nodReactions.guestKey, who.guestKey!),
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
    z.object({ groupId: z.uuid(), note: z.string().trim().min(1).max(1000) }).parse(data),
  )
  .handler(async ({ data }) => {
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
