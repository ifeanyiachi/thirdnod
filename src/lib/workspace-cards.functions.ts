import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, sql, inArray } from 'drizzle-orm'
import crypto from 'crypto'
import { db } from './db'
import { gifOrOwnMediaUrl, ownMediaUrl } from './media-url'
import {
  cardSigningEvents,
  cardSigningRecipients,
  cardSigningMessages,
  cardSigningMessageReactions,
  workspaces,
  workspaceMembers,
  users,
  nods,
  nodRecipients,
  orgTeamMembers,
} from './db/schema'
import { requireWorkspaceMember } from './workspace-auth'
import { hasMinRole, type WorkspaceRole } from './permissions'
import { generateSlug } from './slug'
import { createNotification } from './notification.functions'

// ── Zod schemas ──────────────────────────────────────────────────────────

const createCardSchema = z.object({
  slug: z.string(),
  occasionType: z.enum([
    'welcome',
    'farewell',
    'get_well',
    'congratulations',
    'thank_you',
    'custom',
  ]),
  title: z.string().min(1).max(200),
  personalNote: z.string().max(2000).nullable().optional(),
  cardTheme: z.string().max(30).optional(),
  scope: z.enum(['company', 'department', 'team']).optional(),
  scopeEntityId: z.uuid().nullable().optional(),
  recipientMemberIds: z.array(z.uuid()).min(1),
  closesAt: z.iso.datetime().nullable().optional(),
  pointsToAward: z.number().int().min(0).optional(),
})

const updateCardSchema = z.object({
  slug: z.string(),
  cardEventId: z.uuid(),
  occasionType: z
    .enum([
      'welcome',
      'farewell',
      'get_well',
      'congratulations',
      'thank_you',
      'custom',
    ])
    .optional(),
  title: z.string().min(1).max(200).optional(),
  personalNote: z.string().max(2000).nullable().optional(),
  cardTheme: z.string().max(30).optional(),
  scope: z.enum(['company', 'department', 'team']).optional(),
  scopeEntityId: z.uuid().nullable().optional(),
  recipientMemberIds: z.array(z.uuid()).min(1).optional(),
  closesAt: z.iso.datetime().nullable().optional(),
  pointsToAward: z.number().int().min(0).optional(),
})

const cardEventIdSchema = z.object({
  slug: z.string(),
  cardEventId: z.uuid(),
})

const listCardsSchema = z.object({
  slug: z.string(),
  status: z
    .enum(['draft', 'open', 'closed', 'delivered'])
    .nullable()
    .optional(),
  createdByMe: z.boolean().optional(),
})

const addCardMessageSchema = z.object({
  slug: z.string(),
  cardEventId: z.uuid(),
  messageBody: z.string().min(1).max(280),
  gifUrl: gifOrOwnMediaUrl.nullable().optional(),
  audioUrl: ownMediaUrl.nullable().optional(),
  audioDuration: z.number().int().nullable().optional(),
  emojiStamp: z.string().max(10).nullable().optional(),
})

const updateCardMessageSchema = z.object({
  slug: z.string(),
  cardEventId: z.uuid(),
  messageBody: z.string().min(1).max(280),
  emojiStamp: z.string().max(10).nullable().optional(),
})

const cardMessageReactionSchema = z.object({
  slug: z.string(),
  messageId: z.uuid(),
  emoji: z.string().min(1).max(10),
})

const cardTokenSchema = z.object({ token: z.string().min(1) })

// ── Helpers ──────────────────────────────────────────────────────────────

async function canCreateCard(
  effectiveRole: WorkspaceRole,
  workspace: { id: string; allowMemberCardCreation: boolean | null },
): Promise<boolean> {
  if (hasMinRole(effectiveRole, 'manager')) {
    return true
  }
  return workspace.allowMemberCardCreation === true
}

async function isCardRecipient(
  cardEventId: string,
  memberId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: cardSigningRecipients.id })
    .from(cardSigningRecipients)
    .where(
      and(
        eq(cardSigningRecipients.cardEventId, cardEventId),
        eq(cardSigningRecipients.memberId, memberId),
      ),
    )
  return !!row
}

// ── Card CRUD ────────────────────────────────────────────────────────────

export const createCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createCardSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member, effectiveRole } = await requireWorkspaceMember(data.slug)

    if (!(await canCreateCard(effectiveRole, workspace))) {
      throw new Error('You do not have permission to create cards')
    }

    // Cannot include self as recipient
    const selfAsRecipient = data.recipientMemberIds.includes(member.id)
    if (selfAsRecipient) {
      throw new Error('You cannot add yourself as a card recipient')
    }

    const [card] = await db
      .insert(cardSigningEvents)
      .values({
        workspaceId: workspace.id,
        createdByMemberId: member.id,
        occasionType: data.occasionType,
        title: data.title,
        personalNote: data.personalNote ?? null,
        cardTheme: data.cardTheme ?? 'classic',
        scope: data.scope ?? 'company',
        scopeEntityId: data.scopeEntityId ?? null,
        status: 'draft',
        closesAt: data.closesAt ? new Date(data.closesAt) : null,
        pointsToAward: data.pointsToAward ?? 0,
      })
      .returning()

    await db.insert(cardSigningRecipients).values(
      data.recipientMemberIds.map((memberId) => ({
        cardEventId: card.id,
        memberId,
      })),
    )

    db.update(workspaceMembers)
      .set({ lastActivityAt: new Date() })
      .where(eq(workspaceMembers.id, member.id))
      .catch(console.error)

    return card
  })

export const updateCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateCardSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')
    if (card.createdByMemberId !== member.id)
      throw new Error('Only the card creator can edit this card')
    if (card.status !== 'draft')
      throw new Error('Only draft cards can be edited')

    const updateFields: Record<string, unknown> = {
      updatedAt: new Date(),
    }
    if (data.occasionType !== undefined)
      updateFields.occasionType = data.occasionType
    if (data.title !== undefined) updateFields.title = data.title
    if (data.personalNote !== undefined)
      updateFields.personalNote = data.personalNote
    if (data.cardTheme !== undefined) updateFields.cardTheme = data.cardTheme
    if (data.scope !== undefined) updateFields.scope = data.scope
    if (data.scopeEntityId !== undefined)
      updateFields.scopeEntityId = data.scopeEntityId
    if (data.closesAt !== undefined)
      updateFields.closesAt = data.closesAt ? new Date(data.closesAt) : null
    if (data.pointsToAward !== undefined)
      updateFields.pointsToAward = data.pointsToAward

    const [updated] = await db
      .update(cardSigningEvents)
      .set(updateFields)
      .where(eq(cardSigningEvents.id, data.cardEventId))
      .returning()

    if (data.recipientMemberIds) {
      await db
        .delete(cardSigningRecipients)
        .where(eq(cardSigningRecipients.cardEventId, data.cardEventId))
      await db.insert(cardSigningRecipients).values(
        data.recipientMemberIds.map((memberId) => ({
          cardEventId: data.cardEventId,
          memberId,
        })),
      )
    }

    return updated
  })

export const deleteCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => cardEventIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')
    if (card.createdByMemberId !== member.id)
      throw new Error('Only the card creator can delete this card')
    if (card.status !== 'draft')
      throw new Error('Only draft cards can be deleted')

    await db
      .delete(cardSigningEvents)
      .where(eq(cardSigningEvents.id, data.cardEventId))

    return { success: true }
  })

export const openCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => cardEventIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')
    if (card.createdByMemberId !== member.id)
      throw new Error('Only the card creator can open this card')
    if (card.status !== 'draft')
      throw new Error('Only draft cards can be opened for signing')

    const [updated] = await db
      .update(cardSigningEvents)
      .set({ status: 'open', updatedAt: new Date() })
      .where(eq(cardSigningEvents.id, data.cardEventId))
      .returning()

    // Get recipient member IDs to exclude from notifications
    const recipientRows = await db
      .select({ memberId: cardSigningRecipients.memberId })
      .from(cardSigningRecipients)
      .where(eq(cardSigningRecipients.cardEventId, data.cardEventId))
    const recipientMemberIds = new Set(recipientRows.map((r) => r.memberId))

    // Get creator info for notification
    const [creator] = await db
      .select({ name: users.displayName, userName: users.name })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.id, member.id))

    const creatorName =
      creator?.name ?? creator?.userName ?? 'A team member'

    // Notify eligible members (exclude recipients)
    const eligibleMembers = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    for (const m of eligibleMembers) {
      if (recipientMemberIds.has(m.memberId)) continue
      if (m.memberId === member.id) continue

      createNotification({
        userId: m.userId,
        type: 'card_signing_invite',
        title: 'Sign a card!',
        body: `${creatorName} started a card: ${card.title}`,
        data: { workspaceSlug: data.slug, cardEventId: data.cardEventId },
      }).catch(() => {})
    }

    return updated
  })

export const closeCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => cardEventIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member, effectiveRole } = await requireWorkspaceMember(data.slug)

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')
    const isCreatorOrAdmin =
      card.createdByMemberId === member.id ||
      hasMinRole(effectiveRole, 'manager')
    if (!isCreatorOrAdmin)
      throw new Error('Only the card creator or an admin can close this card')
    if (card.status !== 'open')
      throw new Error('Only open cards can be closed')

    const [updated] = await db
      .update(cardSigningEvents)
      .set({
        status: 'closed',
        closedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(cardSigningEvents.id, data.cardEventId))
      .returning()

    return updated
  })

export const deliverCard = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => cardEventIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member, effectiveRole } = await requireWorkspaceMember(
      data.slug,
    )

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')
    const isCreatorOrAdmin =
      card.createdByMemberId === member.id ||
      hasMinRole(effectiveRole, 'manager')
    if (!isCreatorOrAdmin)
      throw new Error('Only the card creator or an admin can deliver this card')
    if (card.status !== 'closed')
      throw new Error('Only closed cards can be delivered')

    const token = crypto.randomUUID().replace(/-/g, '')
    const cardUrl = `/card/${token}`

    // Get recipients
    const recipients = await db
      .select({
        memberId: cardSigningRecipients.memberId,
        userId: workspaceMembers.userId,
        name: users.displayName,
        userName: users.name,
        email: users.email,
      })
      .from(cardSigningRecipients)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, cardSigningRecipients.memberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(cardSigningRecipients.cardEventId, data.cardEventId))

    // Count signatures
    const [sigCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(cardSigningMessages)
      .where(eq(cardSigningMessages.cardEventId, data.cardEventId))

    // Create feed post
    const nodSlug = generateSlug(`card-${card.title}`)
    const [newNod] = await db
      .insert(nods)
      .values({
        senderId: session.user.id,
        workspaceId: workspace.id,
        status: 'published',
        postType: 'card_signing',
        messageBody: card.title,
        slug: nodSlug,
        metadata: {
          cardEventId: card.id,
          occasionType: card.occasionType,
          title: card.title,
          cardTheme: card.cardTheme,
          recipientCount: recipients.length,
          signatureCount: sigCount?.count ?? 0,
          cardAccessToken: token,
        },
        publishedAt: sql`now()`,
      })
      .returning()

    // Add nod recipients
    for (const r of recipients) {
      await db.insert(nodRecipients).values({
        nodId: newNod.id,
        recipientName: r.name ?? r.userName ?? 'Team Member',
        email: r.email,
        claimedByUserId: r.userId,
      })
    }

    // Update card event
    await db
      .update(cardSigningEvents)
      .set({
        status: 'delivered',
        deliveredAt: new Date(),
        cardAccessToken: token,
        cardUrl,
        nodId: newNod.id,
        updatedAt: new Date(),
      })
      .where(eq(cardSigningEvents.id, data.cardEventId))

    // Award points to signers
    if (card.pointsToAward && card.pointsToAward > 0) {
      const { awardPoints } = await import('./services/points')
      const signers = await db
        .select({ memberId: cardSigningMessages.authorMemberId })
        .from(cardSigningMessages)
        .where(eq(cardSigningMessages.cardEventId, data.cardEventId))

      for (const signer of signers) {
        awardPoints({
          workspaceId: workspace.id,
          memberId: signer.memberId,
          balanceType: 'redeemable',
          type: 'milestone_awarded',
          points: card.pointsToAward,
          nodId: newNod.id,
          refType: 'card_signing_event',
          refId: card.id,
        }).catch(console.error)
      }
    }

    // Notify recipients
    for (const r of recipients) {
      createNotification({
        userId: r.userId,
        type: 'card_delivered',
        title: 'You received a card!',
        body: `Your team signed a card for you: ${card.title}`,
        data: {
          workspaceSlug: data.slug,
          cardEventId: data.cardEventId,
          cardUrl,
        },
      }).catch(() => {})
    }

    // Email recipients
    const { sendEmail } = await import('./email')
    const { env } = await import('./env')
    const { buildNotificationEmailHtml, escapeHtml } = await import('./email-templates')

    for (const r of recipients) {
      if (!r.email) continue
      const recipientName = r.name ?? r.userName ?? 'there'
      const html = buildNotificationEmailHtml({
        headerTitle: `You received a card: ${card.title}`,
        bodyHtml: `<p>Hi ${escapeHtml(recipientName)},</p><p>Your team signed a card for you! ${sigCount?.count ?? 0} people left messages.</p>`,
        ctaUrl: `${env.APP_URL}${cardUrl}`,
        ctaLabel: 'View Your Card',
      })

      sendEmail({
        to: r.email,
        subject: `You received a card: ${card.title}`,
        html,
        text: `Hi ${recipientName}, your team signed a card for you: ${card.title}. View it at ${env.APP_URL}${cardUrl}`,
      }).catch(console.error)
    }

    return { nodId: newNod.id, slug: nodSlug, cardUrl }
  })

// ── Card Queries ─────────────────────────────────────────────────────────

export const getCard = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => cardEventIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')

    const isRecipient = await isCardRecipient(data.cardEventId, member.id)

    // Recipients cannot see card details until delivered
    if (isRecipient && card.status !== 'delivered') {
      throw new Error('This card is not available yet')
    }

    // Get recipients
    const recipientRows = await db
      .select({
        id: cardSigningRecipients.id,
        memberId: cardSigningRecipients.memberId,
        name: users.displayName,
        userName: users.name,
        image: users.image,
      })
      .from(cardSigningRecipients)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, cardSigningRecipients.memberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(cardSigningRecipients.cardEventId, data.cardEventId))

    // Get messages with author info
    const messages = await db
      .select({
        id: cardSigningMessages.id,
        authorMemberId: cardSigningMessages.authorMemberId,
        messageBody: cardSigningMessages.messageBody,
        gifUrl: cardSigningMessages.gifUrl,
        audioUrl: cardSigningMessages.audioUrl,
        audioDuration: cardSigningMessages.audioDuration,
        emojiStamp: cardSigningMessages.emojiStamp,
        displayOrder: cardSigningMessages.displayOrder,
        createdAt: cardSigningMessages.createdAt,
        authorName: users.displayName,
        authorUserName: users.name,
        authorImage: users.image,
      })
      .from(cardSigningMessages)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, cardSigningMessages.authorMemberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(cardSigningMessages.cardEventId, data.cardEventId))
      .orderBy(cardSigningMessages.displayOrder, cardSigningMessages.createdAt)

    // Get reactions for all messages
    const messageIds = messages.map((m) => m.id)
    let reactions: Array<{
      messageId: string
      memberId: string
      emoji: string
    }> = []
    if (messageIds.length > 0) {
      reactions = await db
        .select({
          messageId: cardSigningMessageReactions.messageId,
          memberId: cardSigningMessageReactions.memberId,
          emoji: cardSigningMessageReactions.emoji,
        })
        .from(cardSigningMessageReactions)
        .where(inArray(cardSigningMessageReactions.messageId, messageIds))
    }

    // Group reactions by message
    const reactionsByMessage: Record<
      string,
      Array<{ emoji: string; count: number; userReacted: boolean }>
    > = {}
    for (const r of reactions) {
      if (!reactionsByMessage[r.messageId]) {
        reactionsByMessage[r.messageId] = []
      }
      const existing = reactionsByMessage[r.messageId].find(
        (e) => e.emoji === r.emoji,
      )
      if (existing) {
        existing.count++
        if (r.memberId === member.id) existing.userReacted = true
      } else {
        reactionsByMessage[r.messageId].push({
          emoji: r.emoji,
          count: 1,
          userReacted: r.memberId === member.id,
        })
      }
    }

    // Get creator info
    const [creator] = await db
      .select({
        memberId: workspaceMembers.id,
        name: users.displayName,
        userName: users.name,
        image: users.image,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.id, card.createdByMemberId))

    // Eligible signers = active members within the card's scope, minus the
    // recipients (a recipient can't sign their own card). Drives the progress
    // denominator on the detail drawer.
    const recipientMemberIdSet = new Set(recipientRows.map((r) => r.memberId))
    let scopeMemberIds: string[]
    if (card.scope === 'team' && card.scopeEntityId) {
      const rows = await db
        .select({ memberId: orgTeamMembers.memberId })
        .from(orgTeamMembers)
        .innerJoin(workspaceMembers, eq(workspaceMembers.id, orgTeamMembers.memberId))
        .where(
          and(
            eq(orgTeamMembers.teamId, card.scopeEntityId),
            eq(workspaceMembers.status, 'active'),
          ),
        )
      scopeMemberIds = rows.map((r) => r.memberId)
    } else if (card.scope === 'department' && card.scopeEntityId) {
      const rows = await db
        .select({ id: workspaceMembers.id })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.departmentId, card.scopeEntityId),
            eq(workspaceMembers.status, 'active'),
          ),
        )
      scopeMemberIds = rows.map((r) => r.id)
    } else {
      const rows = await db
        .select({ id: workspaceMembers.id })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.status, 'active'),
          ),
        )
      scopeMemberIds = rows.map((r) => r.id)
    }
    const eligibleSignerCount = scopeMemberIds.filter(
      (id) => !recipientMemberIdSet.has(id),
    ).length

    return {
      ...card,
      isRecipient,
      isCreator: card.createdByMemberId === member.id,
      eligibleSignerCount,
      creator,
      recipients: recipientRows,
      messages: messages.map((m) => ({
        ...m,
        reactions: reactionsByMessage[m.id] ?? [],
      })),
    }
  })

export const listCards = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => listCardsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    // Base query conditions
    const conditions = [eq(cardSigningEvents.workspaceId, workspace.id)]

    if (data.status) {
      conditions.push(eq(cardSigningEvents.status, data.status))
    }

    if (data.createdByMe) {
      conditions.push(eq(cardSigningEvents.createdByMemberId, member.id))
    }

    const cards = await db
      .select()
      .from(cardSigningEvents)
      .where(and(...conditions))
      .orderBy(desc(cardSigningEvents.createdAt))

    // Exclude cards where the user is a recipient (for open cards)
    const cardIds = cards.map((c) => c.id)
    let recipientCardIds = new Set<string>()
    if (cardIds.length > 0) {
      const recipientRows = await db
        .select({ cardEventId: cardSigningRecipients.cardEventId })
        .from(cardSigningRecipients)
        .where(
          and(
            inArray(cardSigningRecipients.cardEventId, cardIds),
            eq(cardSigningRecipients.memberId, member.id),
          ),
        )
      recipientCardIds = new Set(recipientRows.map((r) => r.cardEventId))
    }

    // Get signature counts
    let sigCounts: Record<string, number> = {}
    if (cardIds.length > 0) {
      const counts = await db
        .select({
          cardEventId: cardSigningMessages.cardEventId,
          count: sql<number>`count(*)::int`,
        })
        .from(cardSigningMessages)
        .where(inArray(cardSigningMessages.cardEventId, cardIds))
        .groupBy(cardSigningMessages.cardEventId)
      sigCounts = Object.fromEntries(
        counts.map((c) => [c.cardEventId, c.count]),
      )
    }

    // Get recipient info
    const recipientsByCard: Record<
      string,
      Array<{ memberId: string; name: string | null; image: string | null }>
    > = {}
    if (cardIds.length > 0) {
      const recipientRows = await db
        .select({
          cardEventId: cardSigningRecipients.cardEventId,
          memberId: cardSigningRecipients.memberId,
          name: users.displayName,
          image: users.image,
        })
        .from(cardSigningRecipients)
        .innerJoin(
          workspaceMembers,
          eq(workspaceMembers.id, cardSigningRecipients.memberId),
        )
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(inArray(cardSigningRecipients.cardEventId, cardIds))

      for (const r of recipientRows) {
        if (!recipientsByCard[r.cardEventId]) {
          recipientsByCard[r.cardEventId] = []
        }
        recipientsByCard[r.cardEventId].push({
          memberId: r.memberId,
          name: r.name,
          image: r.image,
        })
      }
    }

    // Filter: hide non-delivered cards where user is a recipient
    const filtered = cards.filter((c) => {
      if (c.status !== 'delivered' && recipientCardIds.has(c.id)) return false
      return true
    })

    return filtered.map((c) => ({
      ...c,
      signatureCount: sigCounts[c.id] ?? 0,
      recipients: recipientsByCard[c.id] ?? [],
      isRecipient: recipientCardIds.has(c.id),
    }))
  })

export const getSignableCardCount = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const openCards = await db
      .select({ id: cardSigningEvents.id })
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.workspaceId, workspace.id),
          eq(cardSigningEvents.status, 'open'),
        ),
      )

    if (openCards.length === 0) return { count: 0 }

    const cardIds = openCards.map((c) => c.id)

    // Exclude cards where user is a recipient
    const recipientRows = await db
      .select({ cardEventId: cardSigningRecipients.cardEventId })
      .from(cardSigningRecipients)
      .where(
        and(
          inArray(cardSigningRecipients.cardEventId, cardIds),
          eq(cardSigningRecipients.memberId, member.id),
        ),
      )
    const recipientCardIds = new Set(recipientRows.map((r) => r.cardEventId))

    // Exclude cards user already signed
    const signedRows = await db
      .select({ cardEventId: cardSigningMessages.cardEventId })
      .from(cardSigningMessages)
      .where(
        and(
          inArray(cardSigningMessages.cardEventId, cardIds),
          eq(cardSigningMessages.authorMemberId, member.id),
        ),
      )
    const signedCardIds = new Set(signedRows.map((r) => r.cardEventId))

    const signableCount = cardIds.filter(
      (id) => !recipientCardIds.has(id) && !signedCardIds.has(id),
    ).length

    return { count: signableCount }
  })

export const getCardByToken = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => cardTokenSchema.parse(data))
  .handler(async ({ data }) => {
    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.cardAccessToken, data.token),
          eq(cardSigningEvents.status, 'delivered'),
        ),
      )

    if (!card) throw new Error('Card not found')

    // Get workspace info
    const [ws] = await db
      .select({ name: workspaces.name, logoUrl: workspaces.logoUrl })
      .from(workspaces)
      .where(eq(workspaces.id, card.workspaceId))

    // Get recipients
    const recipientRows = await db
      .select({
        memberId: cardSigningRecipients.memberId,
        name: users.displayName,
        userName: users.name,
        image: users.image,
      })
      .from(cardSigningRecipients)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, cardSigningRecipients.memberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(cardSigningRecipients.cardEventId, card.id))

    // Get messages with author info
    const messages = await db
      .select({
        id: cardSigningMessages.id,
        messageBody: cardSigningMessages.messageBody,
        gifUrl: cardSigningMessages.gifUrl,
        audioUrl: cardSigningMessages.audioUrl,
        audioDuration: cardSigningMessages.audioDuration,
        emojiStamp: cardSigningMessages.emojiStamp,
        displayOrder: cardSigningMessages.displayOrder,
        createdAt: cardSigningMessages.createdAt,
        authorName: users.displayName,
        authorUserName: users.name,
        authorImage: users.image,
      })
      .from(cardSigningMessages)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, cardSigningMessages.authorMemberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(cardSigningMessages.cardEventId, card.id))
      .orderBy(cardSigningMessages.displayOrder, cardSigningMessages.createdAt)

    // Get reactions
    const messageIds = messages.map((m) => m.id)
    let reactions: Array<{
      messageId: string
      emoji: string
    }> = []
    if (messageIds.length > 0) {
      reactions = await db
        .select({
          messageId: cardSigningMessageReactions.messageId,
          emoji: cardSigningMessageReactions.emoji,
        })
        .from(cardSigningMessageReactions)
        .where(inArray(cardSigningMessageReactions.messageId, messageIds))
    }

    const reactionsByMessage: Record<
      string,
      Array<{ emoji: string; count: number }>
    > = {}
    for (const r of reactions) {
      if (!reactionsByMessage[r.messageId]) {
        reactionsByMessage[r.messageId] = []
      }
      const existing = reactionsByMessage[r.messageId].find(
        (e) => e.emoji === r.emoji,
      )
      if (existing) {
        existing.count++
      } else {
        reactionsByMessage[r.messageId].push({ emoji: r.emoji, count: 1 })
      }
    }

    return {
      title: card.title,
      occasionType: card.occasionType,
      cardTheme: card.cardTheme,
      personalNote: card.personalNote,
      deliveredAt: card.deliveredAt,
      workspace: ws,
      recipients: recipientRows,
      messages: messages.map((m) => ({
        ...m,
        reactions: reactionsByMessage[m.id] ?? [],
      })),
    }
  })

// ── Message CRUD ─────────────────────────────────────────────────────────

export const addCardMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addCardMessageSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')
    if (card.status !== 'open')
      throw new Error('This card is not open for signing')

    if (await isCardRecipient(data.cardEventId, member.id)) {
      throw new Error('Recipients cannot sign their own card')
    }

    // Upsert — one signature per member
    const [message] = await db
      .insert(cardSigningMessages)
      .values({
        cardEventId: data.cardEventId,
        authorMemberId: member.id,
        messageBody: data.messageBody,
        gifUrl: data.gifUrl ?? null,
        audioUrl: data.audioUrl ?? null,
        audioDuration: data.audioDuration ?? null,
        emojiStamp: data.emojiStamp ?? null,
      })
      .onConflictDoUpdate({
        target: [
          cardSigningMessages.cardEventId,
          cardSigningMessages.authorMemberId,
        ],
        set: {
          messageBody: data.messageBody,
          gifUrl: data.gifUrl ?? null,
          audioUrl: data.audioUrl ?? null,
          audioDuration: data.audioDuration ?? null,
          emojiStamp: data.emojiStamp ?? null,
          updatedAt: new Date(),
        },
      })
      .returning()

    db.update(workspaceMembers)
      .set({ lastActivityAt: new Date() })
      .where(eq(workspaceMembers.id, member.id))
      .catch(console.error)

    // Notify card creator (throttled: first signature, then every 5th)
    const [sigCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(cardSigningMessages)
      .where(eq(cardSigningMessages.cardEventId, data.cardEventId))

    const count = sigCount?.count ?? 0
    if (count === 1 || count % 5 === 0) {
      const [creator] = await db
        .select({ userId: workspaceMembers.userId })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.id, card.createdByMemberId))

      if (creator && creator.userId) {
        const [signer] = await db
          .select({ name: users.displayName, userName: users.name })
          .from(workspaceMembers)
          .innerJoin(users, eq(users.id, workspaceMembers.userId))
          .where(eq(workspaceMembers.id, member.id))

        const signerName =
          signer?.name ?? signer?.userName ?? 'Someone'

        createNotification({
          userId: creator.userId,
          type: 'card_new_signature',
          title: 'New card signature',
          body:
            count === 1
              ? `${signerName} signed your card: ${card.title}`
              : `${signerName} and others signed your card (${count} total)`,
          data: {
            workspaceSlug: data.slug,
            cardEventId: data.cardEventId,
          },
        }).catch(() => {})
      }
    }

    return message
  })

export const updateCardMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateCardMessageSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')
    if (card.status !== 'open')
      throw new Error('This card is not open for signing')

    const [existing] = await db
      .select()
      .from(cardSigningMessages)
      .where(
        and(
          eq(cardSigningMessages.cardEventId, data.cardEventId),
          eq(cardSigningMessages.authorMemberId, member.id),
        ),
      )

    if (!existing) throw new Error('You have not signed this card yet')

    const [updated] = await db
      .update(cardSigningMessages)
      .set({
        messageBody: data.messageBody,
        emojiStamp: data.emojiStamp ?? existing.emojiStamp,
        updatedAt: new Date(),
      })
      .where(eq(cardSigningMessages.id, existing.id))
      .returning()

    return updated
  })

export const deleteCardMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => cardEventIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [card] = await db
      .select()
      .from(cardSigningEvents)
      .where(
        and(
          eq(cardSigningEvents.id, data.cardEventId),
          eq(cardSigningEvents.workspaceId, workspace.id),
        ),
      )

    if (!card) throw new Error('Card not found')
    if (card.status !== 'open')
      throw new Error('This card is not open for signing')

    const [existing] = await db
      .select()
      .from(cardSigningMessages)
      .where(
        and(
          eq(cardSigningMessages.cardEventId, data.cardEventId),
          eq(cardSigningMessages.authorMemberId, member.id),
        ),
      )

    if (!existing) throw new Error('You have not signed this card yet')

    await db
      .delete(cardSigningMessages)
      .where(eq(cardSigningMessages.id, existing.id))

    return { success: true }
  })

// ── Message Reactions ────────────────────────────────────────────────────

export const addCardMessageReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => cardMessageReactionSchema.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [reaction] = await db
      .insert(cardSigningMessageReactions)
      .values({
        messageId: data.messageId,
        memberId: member.id,
        emoji: data.emoji,
      })
      .onConflictDoNothing()
      .returning()

    return { added: !!reaction }
  })

export const removeCardMessageReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => cardMessageReactionSchema.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    await db
      .delete(cardSigningMessageReactions)
      .where(
        and(
          eq(cardSigningMessageReactions.messageId, data.messageId),
          eq(cardSigningMessageReactions.memberId, member.id),
          eq(cardSigningMessageReactions.emoji, data.emoji),
        ),
      )

    return { removed: true }
  })
