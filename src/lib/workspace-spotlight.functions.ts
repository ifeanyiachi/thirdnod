import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, sql, inArray, isNull, count } from 'drizzle-orm'
import { db } from './db'
import {
  nods,
  nodRecipients,
  nodValueTags,
  nodReactions,
  users,
  workspaceMembers,
  workspaceValues,
  workspaceSpotlightSettings,
  pointsTransactions,
} from './db/schema'
import {
  requireWorkspaceMember,
  requireWorkspaceAdmin,
  requireWorkspaceManager,
} from './workspace-auth'
import { generateSlug } from './slug'
import { createNotification } from './notification.functions'
import {
  sendSpotlightReceivedEmail,
  sendSpotlightRejectedEmail,
} from './services/email-dispatch'

// ── Zod schemas ──────────────────────────────────────────────────────────

const spotlightBaseSchema = z.object({
  slug: z.string(),
  messageBody: z.string().min(1).max(30000),
  summary: z.string().max(150).optional(),
  recipientUserIds: z.array(z.uuid()).min(1).max(20),
  valueIds: z.array(z.uuid()).max(5).optional(),
  heroImageUrl: z.string().url().max(500).optional(),
  badgeId: z.uuid().optional(),
  pointsPerRecipient: z.number().int().min(0).max(100000).optional(),
  pointsDistributionMode: z.enum(['each', 'split']).optional(),
  customization: z.record(z.string(), z.any()).optional(),
})

const createSpotlightSchema = spotlightBaseSchema.extend({
  scheduledAt: z.iso.datetime().optional(),
  pinDurationHours: z.number().int().min(0).max(168).optional(),
})

const updateSpotlightSchema = spotlightBaseSchema.partial().extend({
  slug: z.string(),
  spotlightId: z.uuid(),
})

const spotlightIdSchema = z.object({
  slug: z.string(),
  spotlightId: z.uuid(),
})

const approvalActionSchema = z.object({
  slug: z.string(),
  spotlightId: z.uuid(),
  action: z.enum(['approve', 'reject']),
  note: z.string().max(500).optional(),
})

const pinSchema = z.object({
  slug: z.string(),
  spotlightId: z.uuid(),
  durationHours: z.number().int().min(1).max(168),
})

const settingsSchema = z.object({
  slug: z.string(),
  managersCanCreate: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  defaultPinDurationHours: z.number().int().min(0).max(168).optional(),
  maxPointsPerSpotlight: z.number().int().min(0).max(100000).optional(),
  monthlySpotlightBudget: z.number().int().min(0).nullable().optional(),
  defaultDistributionMode: z.enum(['each', 'split']).optional(),
})

// ── Internal helpers ─────────────────────────────────────────────────────

async function getOrCreateSettings(workspaceId: string) {
  const [existing] = await db
    .select()
    .from(workspaceSpotlightSettings)
    .where(eq(workspaceSpotlightSettings.workspaceId, workspaceId))
    .limit(1)

  if (existing) return existing

  const [created] = await db
    .insert(workspaceSpotlightSettings)
    .values({ workspaceId })
    .onConflictDoNothing()
    .returning()

  if (!created) {
    const [row] = await db
      .select()
      .from(workspaceSpotlightSettings)
      .where(eq(workspaceSpotlightSettings.workspaceId, workspaceId))
      .limit(1)
    return row!
  }

  return created
}

async function awardSpotlightPoints(
  tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
  opts: {
    workspaceId: string
    nodId: string
    recipients: Array<{ memberId: string; userId: string }>
    pointsPerRecipient: number
    distributionMode: string
  },
) {
  const { workspaceId, nodId, recipients, pointsPerRecipient, distributionMode } =
    opts
  const perPerson =
    distributionMode === 'split'
      ? Math.floor(pointsPerRecipient / recipients.length)
      : pointsPerRecipient

  for (const r of recipients) {
    if (perPerson <= 0) continue
    await tx.insert(pointsTransactions).values({
      workspaceId,
      memberId: r.memberId,
      balanceType: 'redeemable',
      type: 'spotlight_received',
      points: perPerson,
      nodId,
    })
    await tx.execute(
      sql`UPDATE workspace_members
          SET points_redeemable_balance = points_redeemable_balance + ${perPerson},
              points_earned_lifetime = points_earned_lifetime + ${perPerson},
              updated_at = now()
          WHERE id = ${r.memberId}`,
    )
  }
}

// ── createSpotlight ──────────────────────────────────────────────────────

export const createSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createSpotlightSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceManager(
      data.slug,
    )

    const settings = await getOrCreateSettings(workspace.id)

    if (member.role === 'manager' && !settings.managersCanCreate) {
      throw new Error(
        'Managers are not permitted to create spotlights in this workspace',
      )
    }

    const recipients = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        userName: users.name,
        userDisplayName: users.displayName,
        userEmail: users.email,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          inArray(workspaceMembers.userId, data.recipientUserIds),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    if (recipients.length === 0) {
      throw new Error('No valid recipients found')
    }

    if (recipients.some((r) => r.userId === session.user.id)) {
      throw new Error('Cannot spotlight yourself')
    }

    const pts = data.pointsPerRecipient ?? 0
    const distributionMode =
      data.pointsDistributionMode ??
      settings.defaultDistributionMode ??
      'each'

    if (pts > 0) {
      if (pts > (settings.maxPointsPerSpotlight ?? Infinity)) {
        throw new Error(
          `Points per recipient exceeds maximum of ${settings.maxPointsPerSpotlight}`,
        )
      }
      const totalPoints =
        distributionMode === 'each' ? pts * recipients.length : pts
      if (settings.monthlySpotlightBudget !== null) {
        const remaining =
          (settings.monthlySpotlightBudget ?? 0) -
          (settings.monthlySpotlightBudgetUsed ?? 0)
        if (totalPoints > remaining) {
          throw new Error(
            `Insufficient spotlight budget. Remaining: ${remaining} points`,
          )
        }
      }
    }

    const needsApproval =
      settings.requireApproval && member.role === 'manager'
    const isScheduled = !!data.scheduledAt

    let status: 'draft' | 'scheduled' | 'published'
    let approvalStatus: string

    if (needsApproval) {
      status = 'draft'
      approvalStatus = 'pending'
    } else if (isScheduled) {
      status = 'scheduled'
      approvalStatus = 'not_required'
    } else {
      status = 'published'
      approvalStatus = 'not_required'
    }

    const pinHours =
      data.pinDurationHours ?? settings.defaultPinDurationHours ?? 72
    const publishTime = isScheduled ? new Date(data.scheduledAt!) : new Date()
    const pinnedUntil =
      pinHours > 0
        ? new Date(publishTime.getTime() + pinHours * 60 * 60 * 1000)
        : null

    const now = new Date()
    const nodSlug = generateSlug(
      data.summary || data.messageBody.replace(/<[^>]*>/g, '').trim(),
    )

    const nodId = await db.transaction(async (tx) => {
      const [nod] = await tx
        .insert(nods)
        .values({
          senderId: session.user.id,
          workspaceId: workspace.id,
          status,
          nodType: recipients.length > 1 ? 'group' : 'individual',
          postType: 'spotlight',
          messageBody: data.messageBody,
          summary: data.summary || null,
          customization: data.customization ?? {},
          mediaUrl: data.heroImageUrl ?? null,
          mediaType: data.heroImageUrl ? 'image' : null,
          scheduledAt: isScheduled ? new Date(data.scheduledAt!) : null,
          publishedAt: status === 'published' ? now : null,
          pinnedUntil: status === 'published' ? pinnedUntil : null,
          approvalStatus,
          spotlightBadgeId: data.badgeId ?? null,
          pointsPerRecipient: pts > 0 ? pts : null,
          pointsDistributionMode:
            recipients.length > 1 ? distributionMode : null,
          slug: nodSlug,
          hiddenFromWall: false,
          createdAt: now,
          updatedAt: now,
        })
        .returning({ id: nods.id })

      const id = nod!.id

      await tx.insert(nodRecipients).values(
        recipients.map((r) => ({
          nodId: id,
          recipientName: r.userDisplayName || r.userName,
          email: r.userEmail,
          claimedByUserId: r.userId,
          sendPhysicalCopy: false,
        })),
      )

      if (data.valueIds?.length) {
        const validValues = await tx
          .select({ id: workspaceValues.id })
          .from(workspaceValues)
          .where(
            and(
              inArray(workspaceValues.id, data.valueIds),
              eq(workspaceValues.workspaceId, workspace.id),
            ),
          )
        const validIds = new Set(validValues.map((v) => v.id))
        const filtered = data.valueIds.filter((vid) => validIds.has(vid))
        if (filtered.length > 0) {
          await tx.insert(nodValueTags).values(
            filtered.map((vid) => ({
              nodId: id,
              workspaceValueId: vid,
            })),
          )
        }
      }

      if (
        status === 'published' &&
        pts > 0 &&
        workspace.recognitionMode !== 'cash'
      ) {
        await awardSpotlightPoints(tx, {
          workspaceId: workspace.id,
          nodId: id,
          recipients: recipients.map((r) => ({
            memberId: r.memberId,
            userId: r.userId,
          })),
          pointsPerRecipient: pts,
          distributionMode,
        })
        if (settings.monthlySpotlightBudget !== null) {
          const totalPoints =
            distributionMode === 'each' ? pts * recipients.length : pts
          await tx
            .update(workspaceSpotlightSettings)
            .set({
              monthlySpotlightBudgetUsed: sql`${workspaceSpotlightSettings.monthlySpotlightBudgetUsed} + ${totalPoints}`,
              updatedAt: now,
            })
            .where(
              eq(workspaceSpotlightSettings.workspaceId, workspace.id),
            )
        }
      }

      return id
    })

    if (status === 'scheduled') {
      const { scheduleEvent } = await import('./event-queue')
      await scheduleEvent('spotlight_publish', new Date(data.scheduledAt!), {
        spotlightId: nodId,
        dedupeKey: nodId,
      }).catch(() => {})
    }

    if (status === 'published' && pinnedUntil) {
      const { scheduleEvent } = await import('./event-queue')
      await scheduleEvent('spotlight_unpin', pinnedUntil, {
        spotlightId: nodId,
        dedupeKey: `unpin_${nodId}`,
      }).catch(() => {})
    }

    if (status === 'published') {
      notifySpotlightPublished(
        workspace.id,
        workspace.slug,
        nodId,
        session.user.name || 'Someone',
        recipients.map((r) => ({
          userId: r.userId,
          name: r.userDisplayName || r.userName,
          email: r.userEmail,
        })),
        pts,
      ).catch(console.error)
    } else if (approvalStatus === 'pending') {
      notifySpotlightPending(
        workspace.id,
        workspace.slug,
        nodId,
        session.user.name || 'Someone',
        recipients.length,
      ).catch(console.error)
    }

    return { spotlightId: nodId, slug: nodSlug, status, approvalStatus }
  })

// ── getSpotlightById ─────────────────────────────────────────────────────

export const getSpotlightById = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceMember(data.slug)

    const [spotlight] = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        status: nods.status,
        postType: nods.postType,
        messageBody: nods.messageBody,
        summary: nods.summary,
        slug: nods.slug,
        mediaUrl: nods.mediaUrl,
        pinnedUntil: nods.pinnedUntil,
        approvalStatus: nods.approvalStatus,
        approvalNote: nods.approvalNote,
        approvalDecidedAt: nods.approvalDecidedAt,
        spotlightBadgeId: nods.spotlightBadgeId,
        pointsPerRecipient: nods.pointsPerRecipient,
        pointsDistributionMode: nods.pointsDistributionMode,
        scheduledAt: nods.scheduledAt,
        publishedAt: nods.publishedAt,
        reactionCount: nods.reactionCount,
        commentCount: nods.commentCount,
        createdAt: nods.createdAt,
        senderName: users.name,
        senderDisplayName: users.displayName,
        senderImage: users.image,
      })
      .from(nods)
      .innerJoin(users, eq(users.id, nods.senderId))
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')

    if (
      spotlight.status !== 'published' &&
      spotlight.senderId !== session.user.id &&
      member.role !== 'workspace_admin'
    ) {
      throw new Error('Spotlight not found')
    }

    const [spotlightRecipients, valueTags, reactions] = await Promise.all([
      db
        .select({
          id: nodRecipients.id,
          recipientName: nodRecipients.recipientName,
          userId: nodRecipients.claimedByUserId,
          userImage: users.image,
        })
        .from(nodRecipients)
        .leftJoin(users, eq(users.id, nodRecipients.claimedByUserId))
        .where(eq(nodRecipients.nodId, spotlight.id)),
      db
        .select({
          id: workspaceValues.id,
          name: workspaceValues.name,
          emoji: workspaceValues.emoji,
          color: workspaceValues.color,
        })
        .from(nodValueTags)
        .innerJoin(
          workspaceValues,
          eq(workspaceValues.id, nodValueTags.workspaceValueId),
        )
        .where(eq(nodValueTags.nodId, spotlight.id)),
      db
        .select({
          emoji: nodReactions.emoji,
          count: count(),
        })
        .from(nodReactions)
        .where(eq(nodReactions.nodId, spotlight.id))
        .groupBy(nodReactions.emoji),
    ])

    return {
      ...spotlight,
      recipients: spotlightRecipients,
      valueTags,
      reactions,
    }
  })

// ── updateSpotlight ──────────────────────────────────────────────────────

export const updateSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateSpotlightSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const [existing] = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        status: nods.status,
      })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!existing) throw new Error('Spotlight not found')
    if (existing.senderId !== session.user.id)
      throw new Error('Only the creator can edit')
    if (existing.status === 'published')
      throw new Error('Cannot edit a published spotlight')

    const updates: Partial<typeof nods.$inferInsert> = {
      updatedAt: new Date(),
    }

    if (data.messageBody !== undefined) updates.messageBody = data.messageBody
    if (data.summary !== undefined) updates.summary = data.summary
    if (data.heroImageUrl !== undefined) {
      updates.mediaUrl = data.heroImageUrl
      updates.mediaType = data.heroImageUrl ? 'image' : null
    }
    if (data.customization !== undefined)
      updates.customization = data.customization
    if (data.badgeId !== undefined) updates.spotlightBadgeId = data.badgeId
    if (data.pointsPerRecipient !== undefined)
      updates.pointsPerRecipient = data.pointsPerRecipient
    if (data.pointsDistributionMode !== undefined)
      updates.pointsDistributionMode = data.pointsDistributionMode

    await db.transaction(async (tx) => {
      await tx
        .update(nods)
        .set(updates)
        .where(eq(nods.id, data.spotlightId))

      if (data.recipientUserIds) {
        const newRecipients = await tx
          .select({
            userId: workspaceMembers.userId,
            userName: users.name,
            userDisplayName: users.displayName,
            userEmail: users.email,
          })
          .from(workspaceMembers)
          .innerJoin(users, eq(users.id, workspaceMembers.userId))
          .where(
            and(
              eq(workspaceMembers.workspaceId, workspace.id),
              inArray(workspaceMembers.userId, data.recipientUserIds),
              eq(workspaceMembers.status, 'active'),
            ),
          )

        await tx
          .delete(nodRecipients)
          .where(eq(nodRecipients.nodId, data.spotlightId))
        if (newRecipients.length > 0) {
          await tx.insert(nodRecipients).values(
            newRecipients.map((r) => ({
              nodId: data.spotlightId,
              recipientName: r.userDisplayName || r.userName,
              email: r.userEmail,
              claimedByUserId: r.userId,
              sendPhysicalCopy: false,
            })),
          )
        }
      }

      if (data.valueIds) {
        await tx
          .delete(nodValueTags)
          .where(eq(nodValueTags.nodId, data.spotlightId))
        if (data.valueIds.length > 0) {
          const validValues = await tx
            .select({ id: workspaceValues.id })
            .from(workspaceValues)
            .where(
              and(
                inArray(workspaceValues.id, data.valueIds),
                eq(workspaceValues.workspaceId, workspace.id),
              ),
            )
          const validIds = validValues.map((v) => v.id)
          if (validIds.length > 0) {
            await tx.insert(nodValueTags).values(
              validIds.map((vid) => ({
                nodId: data.spotlightId,
                workspaceValueId: vid,
              })),
            )
          }
        }
      }
    })

    return { spotlightId: data.spotlightId }
  })

// ── publishSpotlight ─────────────────────────────────────────────────────

export const publishSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const [spotlight] = await db
      .select()
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          eq(nods.senderId, session.user.id),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')
    if (spotlight.status === 'published')
      throw new Error('Already published')
    if (spotlight.approvalStatus === 'pending')
      throw new Error('Spotlight is awaiting approval')
    if (spotlight.approvalStatus === 'rejected')
      throw new Error(
        'Spotlight was rejected. Edit and resubmit for approval.',
      )

    const now = new Date()
    const settings = await getOrCreateSettings(workspace.id)
    const pinHours = settings.defaultPinDurationHours ?? 72
    const pinnedUntil =
      pinHours > 0
        ? new Date(now.getTime() + pinHours * 60 * 60 * 1000)
        : null

    await db.transaction(async (tx) => {
      await tx
        .update(nods)
        .set({
          status: 'published',
          publishedAt: now,
          pinnedUntil,
          updatedAt: now,
        })
        .where(eq(nods.id, data.spotlightId))

      const pts = spotlight.pointsPerRecipient ?? 0
      if (pts > 0 && workspace.recognitionMode !== 'cash') {
        const spotlightRecipients = await tx
          .select({
            memberId: workspaceMembers.id,
            userId: workspaceMembers.userId,
          })
          .from(nodRecipients)
          .innerJoin(
            workspaceMembers,
            and(
              eq(workspaceMembers.userId, nodRecipients.claimedByUserId),
              eq(workspaceMembers.workspaceId, workspace.id),
            ),
          )
          .where(eq(nodRecipients.nodId, data.spotlightId))

        await awardSpotlightPoints(tx, {
          workspaceId: workspace.id,
          nodId: data.spotlightId,
          recipients: spotlightRecipients,
          pointsPerRecipient: pts,
          distributionMode:
            spotlight.pointsDistributionMode ?? 'each',
        })
      }
    })

    const recipientUsers = await db
      .select({
        userId: nodRecipients.claimedByUserId,
        recipientName: nodRecipients.recipientName,
        email: nodRecipients.email,
      })
      .from(nodRecipients)
      .where(eq(nodRecipients.nodId, data.spotlightId))

    if (pinnedUntil) {
      const { scheduleEvent } = await import('./event-queue')
      await scheduleEvent('spotlight_unpin', pinnedUntil, {
        spotlightId: data.spotlightId,
        dedupeKey: `unpin_${data.spotlightId}`,
      }).catch(() => {})
    }

    notifySpotlightPublished(
      workspace.id,
      workspace.slug,
      data.spotlightId,
      session.user.name || 'Someone',
      recipientUsers
        .filter((r) => r.userId)
        .map((r) => ({ userId: r.userId!, name: r.recipientName, email: r.email ?? undefined })),
      spotlight.pointsPerRecipient ?? 0,
    ).catch(console.error)

    return { spotlightId: data.spotlightId, status: 'published' as const }
  })

// ── scheduleSpotlight ────────────────────────────────────────────────────

const scheduleSchema = z.object({
  slug: z.string(),
  spotlightId: z.uuid(),
  scheduledAt: z.iso.datetime(),
})

export const scheduleSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => scheduleSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const scheduledDate = new Date(data.scheduledAt)
    if (scheduledDate <= new Date()) {
      throw new Error('Scheduled date must be in the future')
    }

    const [spotlight] = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        status: nods.status,
      })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          eq(nods.senderId, session.user.id),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')
    if (spotlight.status === 'published')
      throw new Error('Cannot schedule a published spotlight')

    await db
      .update(nods)
      .set({
        status: 'scheduled',
        scheduledAt: scheduledDate,
        updatedAt: new Date(),
      })
      .where(eq(nods.id, data.spotlightId))

    const { scheduleEventIfNotExists } = await import('./event-queue')
    await scheduleEventIfNotExists('spotlight_publish', scheduledDate, {
      spotlightId: data.spotlightId,
    }, data.spotlightId).catch(() => {})

    return {
      spotlightId: data.spotlightId,
      status: 'scheduled' as const,
      scheduledAt: data.scheduledAt,
    }
  })

// ── handleSpotlightApproval ──────────────────────────────────────────────

export const handleSpotlightApproval = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => approvalActionSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceAdmin(data.slug)

    const [spotlight] = await db
      .select()
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')
    if (spotlight.approvalStatus !== 'pending')
      throw new Error('Spotlight is not pending approval')

    const now = new Date()

    if (data.action === 'approve') {
      const isScheduled =
        spotlight.scheduledAt && spotlight.scheduledAt > now
      const settings = await getOrCreateSettings(workspace.id)
      const pinHours = settings.defaultPinDurationHours ?? 72
      const publishTime = isScheduled ? spotlight.scheduledAt! : now
      const pinnedUntil =
        pinHours > 0
          ? new Date(publishTime.getTime() + pinHours * 60 * 60 * 1000)
          : null

      await db.transaction(async (tx) => {
        await tx
          .update(nods)
          .set({
            status: isScheduled ? 'scheduled' : 'published',
            approvalStatus: 'approved',
            approvedByMemberId: member.id,
            approvalNote: data.note ?? null,
            approvalDecidedAt: now,
            publishedAt: isScheduled ? null : now,
            pinnedUntil: isScheduled ? null : pinnedUntil,
            updatedAt: now,
          })
          .where(eq(nods.id, data.spotlightId))

        if (!isScheduled) {
          const pts = spotlight.pointsPerRecipient ?? 0
          if (pts > 0 && workspace.recognitionMode !== 'cash') {
            const spotlightRecipients = await tx
              .select({
                memberId: workspaceMembers.id,
                userId: workspaceMembers.userId,
              })
              .from(nodRecipients)
              .innerJoin(
                workspaceMembers,
                and(
                  eq(
                    workspaceMembers.userId,
                    nodRecipients.claimedByUserId,
                  ),
                  eq(workspaceMembers.workspaceId, workspace.id),
                ),
              )
              .where(eq(nodRecipients.nodId, data.spotlightId))

            await awardSpotlightPoints(tx, {
              workspaceId: workspace.id,
              nodId: data.spotlightId,
              recipients: spotlightRecipients,
              pointsPerRecipient: pts,
              distributionMode:
                spotlight.pointsDistributionMode ?? 'each',
            })
          }
        }
      })

      if (isScheduled) {
        const { scheduleEvent } = await import('./event-queue')
        await scheduleEvent('spotlight_publish', spotlight.scheduledAt!, {
          spotlightId: data.spotlightId,
          dedupeKey: data.spotlightId,
        }).catch(() => {})
      } else if (pinnedUntil) {
        const { scheduleEvent } = await import('./event-queue')
        await scheduleEvent('spotlight_unpin', pinnedUntil, {
          spotlightId: data.spotlightId,
          dedupeKey: `unpin_${data.spotlightId}`,
        }).catch(() => {})
      }

      createNotification({
        userId: spotlight.senderId!,
        type: 'spotlight_approved',
        title: 'Your spotlight was approved',
        body: 'Your spotlight has been approved and is now live.',
        data: {
          workspaceId: workspace.id,
          workspaceSlug: workspace.slug,
          spotlightId: data.spotlightId,
        },
      }).catch(console.error)

      if (!isScheduled) {
        const recipientUsers = await db
          .select({
            userId: nodRecipients.claimedByUserId,
            recipientName: nodRecipients.recipientName,
            email: nodRecipients.email,
          })
          .from(nodRecipients)
          .where(eq(nodRecipients.nodId, data.spotlightId))

        const senderName = await db
          .select({ name: users.name })
          .from(users)
          .where(eq(users.id, spotlight.senderId!))
          .limit(1)

        notifySpotlightPublished(
          workspace.id,
          workspace.slug,
          data.spotlightId,
          senderName[0]?.name || 'Someone',
          recipientUsers
            .filter((r) => r.userId)
            .map((r) => ({
              userId: r.userId!,
              name: r.recipientName,
              email: r.email ?? undefined,
            })),
          spotlight.pointsPerRecipient ?? 0,
        ).catch(console.error)
      }
    } else {
      await db
        .update(nods)
        .set({
          approvalStatus: 'rejected',
          approvedByMemberId: member.id,
          approvalNote: data.note ?? null,
          approvalDecidedAt: now,
          updatedAt: now,
        })
        .where(eq(nods.id, data.spotlightId))

      createNotification({
        userId: spotlight.senderId!,
        type: 'spotlight_rejected',
        title: 'Your spotlight was returned',
        body: data.note
          ? `Your spotlight was returned for revision: ${data.note}`
          : 'Your spotlight was returned for revision.',
        data: {
          workspaceId: workspace.id,
          workspaceSlug: workspace.slug,
          spotlightId: data.spotlightId,
          rejectionNote: data.note,
        },
      }).catch(console.error)

      if (spotlight.senderId) {
        const [sender] = await db
          .select({ name: users.name, email: users.email })
          .from(users)
          .where(eq(users.id, spotlight.senderId))
          .limit(1)
        if (sender?.email) {
          sendSpotlightRejectedEmail({
            recipientEmail: sender.email,
            recipientName: sender.name || 'there',
            rejectionNote: data.note,
            workspaceSlug: workspace.slug,
            spotlightId: data.spotlightId,
          }).catch(console.error)
        }
      }
    }

    return { spotlightId: data.spotlightId, action: data.action }
  })

// ── getPendingSpotlights ─────────────────────────────────────────────────

export const getPendingSpotlights = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const spotlights = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        senderName: users.name,
        senderDisplayName: users.displayName,
        senderImage: users.image,
        messageBody: nods.messageBody,
        summary: nods.summary,
        mediaUrl: nods.mediaUrl,
        pointsPerRecipient: nods.pointsPerRecipient,
        pointsDistributionMode: nods.pointsDistributionMode,
        scheduledAt: nods.scheduledAt,
        createdAt: nods.createdAt,
      })
      .from(nods)
      .innerJoin(users, eq(users.id, nods.senderId))
      .where(
        and(
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          sql`${nods.approvalStatus} = 'pending'`,
          isNull(nods.deletedAt),
        ),
      )
      .orderBy(desc(nods.createdAt))

    const spotlightIds = spotlights.map((s) => s.id)
    const allRecipients =
      spotlightIds.length > 0
        ? await db
            .select({
              nodId: nodRecipients.nodId,
              recipientName: nodRecipients.recipientName,
              userId: nodRecipients.claimedByUserId,
            })
            .from(nodRecipients)
            .where(inArray(nodRecipients.nodId, spotlightIds))
        : []

    const recipientsByNod = new Map<string, typeof allRecipients>()
    for (const r of allRecipients) {
      const list = recipientsByNod.get(r.nodId!) ?? []
      list.push(r)
      recipientsByNod.set(r.nodId!, list)
    }

    return spotlights.map((s) => ({
      ...s,
      recipients: recipientsByNod.get(s.id) ?? [],
    }))
  })

export const getPendingSpotlightCount = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)
    if (member.role !== 'workspace_admin') return { count: 0 }

    const [row] = await db
      .select({ value: count() })
      .from(nods)
      .where(
        and(
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          sql`${nods.approvalStatus} = 'pending'`,
          isNull(nods.deletedAt),
        ),
      )

    return { count: Number(row?.value ?? 0) }
  })

// ── pinSpotlight / unpinSpotlight ────────────────────────────────────────

export const pinSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => pinSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const now = new Date()
    const pinnedUntil = new Date(
      now.getTime() + data.durationHours * 60 * 60 * 1000,
    )

    const result = await db
      .update(nods)
      .set({ pinnedUntil, updatedAt: now })
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
        ),
      )
      .returning({ id: nods.id })

    if (result.length === 0)
      throw new Error('Published spotlight not found')

    const { scheduleEvent } = await import('./event-queue')
    await scheduleEvent('spotlight_unpin', pinnedUntil, {
      spotlightId: data.spotlightId,
      dedupeKey: `unpin_${data.spotlightId}`,
    }).catch(() => {})

    return {
      spotlightId: data.spotlightId,
      pinnedUntil: pinnedUntil.toISOString(),
    }
  })

export const unpinSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    await db
      .update(nods)
      .set({ pinnedUntil: null, updatedAt: new Date() })
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )

    return { spotlightId: data.spotlightId }
  })

// ── deleteSpotlight ──────────────────────────────────────────────────────

export const deleteSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceManager(
      data.slug,
    )

    const [spotlight] = await db
      .select({ id: nods.id, senderId: nods.senderId })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')
    if (
      spotlight.senderId !== session.user.id &&
      member.role !== 'workspace_admin'
    ) {
      throw new Error(
        'Only the creator or an admin can delete a spotlight',
      )
    }

    await db
      .update(nods)
      .set({
        deletedAt: new Date(),
        status: 'deleted',
        pinnedUntil: null,
      })
      .where(eq(nods.id, data.spotlightId))

    return { spotlightId: data.spotlightId, deleted: true }
  })

// ── resubmitSpotlight ───────────────────────────────────────────────────

export const resubmitSpotlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => spotlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const [spotlight] = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        approvalStatus: nods.approvalStatus,
      })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.spotlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'spotlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!spotlight) throw new Error('Spotlight not found')
    if (spotlight.senderId !== session.user.id)
      throw new Error('Only the creator can resubmit')
    if (spotlight.approvalStatus !== 'rejected')
      throw new Error('Only rejected spotlights can be resubmitted')

    const now = new Date()
    await db
      .update(nods)
      .set({
        approvalStatus: 'pending',
        approvalNote: null,
        approvalDecidedAt: null,
        approvedByMemberId: null,
        updatedAt: now,
      })
      .where(eq(nods.id, data.spotlightId))

    const recipientCount = await db
      .select({ value: count() })
      .from(nodRecipients)
      .where(eq(nodRecipients.nodId, data.spotlightId))

    notifySpotlightPending(
      workspace.id,
      workspace.slug,
      data.spotlightId,
      session.user.name || 'Someone',
      Number(recipientCount[0]?.value ?? 0),
    ).catch(console.error)

    return { spotlightId: data.spotlightId, approvalStatus: 'pending' as const }
  })

// ── getSpotlightComposerData ─────────────────────────────────────────────

export const getSpotlightComposerData = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)
    const settings = await getOrCreateSettings(workspace.id)

    if (member.role === 'manager' && !settings.managersCanCreate) {
      throw new Error('Managers are not permitted to create spotlights in this workspace')
    }

    return {
      requireApproval: member.role === 'manager' && (settings.requireApproval ?? false),
      defaultPinDurationHours: settings.defaultPinDurationHours ?? 72,
      maxPointsPerSpotlight: settings.maxPointsPerSpotlight ?? 1000,
      monthlySpotlightBudget: settings.monthlySpotlightBudget,
      monthlySpotlightBudgetUsed: settings.monthlySpotlightBudgetUsed ?? 0,
      defaultDistributionMode: (settings.defaultDistributionMode ?? 'each') as 'each' | 'split',
      recognitionMode: workspace.recognitionMode,
    }
  })

// ── getSpotlightSettings / updateSpotlightSettings ───────────────────────

export const getSpotlightSettings = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)
    return getOrCreateSettings(workspace.id)
  })

export const updateSpotlightSettings = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => settingsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)
    const { slug: _slug, ...updates } = data

    await db
      .insert(workspaceSpotlightSettings)
      .values({
        workspaceId: workspace.id,
        ...updates,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: workspaceSpotlightSettings.workspaceId,
        set: { ...updates, updatedAt: new Date() },
      })

    return getOrCreateSettings(workspace.id)
  })

// ── Notification helpers ─────────────────────────────────────────────────

async function notifySpotlightPublished(
  workspaceId: string,
  workspaceSlug: string,
  spotlightId: string,
  senderName: string,
  recipients: Array<{ userId: string; name: string; email?: string }>,
  pointsAwarded: number,
) {
  const recipientNames = recipients.map((r) => r.name)

  for (const r of recipients) {
    await createNotification({
      userId: r.userId,
      type: 'spotlight_received',
      title: "You've been spotlighted!",
      body: `${senderName} spotlighted you${pointsAwarded > 0 ? ` and awarded ${pointsAwarded} points` : ''}.`,
      data: {
        workspaceId,
        workspaceSlug,
        spotlightId,
        senderName,
        recipientNames,
        pointsAwarded: pointsAwarded > 0 ? pointsAwarded : undefined,
      },
    })

    if (r.email) {
      sendSpotlightReceivedEmail({
        recipientEmail: r.email,
        recipientName: r.name,
        senderName,
        workspaceSlug,
        spotlightId,
        pointsAwarded: pointsAwarded > 0 ? pointsAwarded : undefined,
      }).catch(console.error)
    }
  }

  const recipientUserIds = new Set(recipients.map((r) => r.userId))
  const allMembers = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.status, 'active'),
      ),
    )

  const summary =
    recipientNames.length <= 3
      ? recipientNames.join(', ')
      : `${recipientNames.slice(0, 2).join(', ')} and ${recipientNames.length - 2} others`

  for (const m of allMembers) {
    if (!m.userId || recipientUserIds.has(m.userId)) continue
    await createNotification({
      userId: m.userId,
      type: 'spotlight_published',
      title: 'New Spotlight',
      body: `${senderName} spotlighted ${summary}.`,
      data: { workspaceId, workspaceSlug, spotlightId, senderName },
    })
  }
}

async function notifySpotlightPending(
  workspaceId: string,
  workspaceSlug: string,
  spotlightId: string,
  creatorName: string,
  recipientCount: number,
) {
  const admins = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.role, 'workspace_admin'),
        eq(workspaceMembers.status, 'active'),
      ),
    )

  for (const admin of admins) {
    if (!admin.userId) continue
    await createNotification({
      userId: admin.userId,
      type: 'spotlight_pending',
      title: 'Spotlight needs approval',
      body: `${creatorName} submitted a spotlight for ${recipientCount} recipient${recipientCount > 1 ? 's' : ''}.`,
      data: {
        workspaceId,
        workspaceSlug,
        spotlightId,
        creatorName,
        recipientCount,
      },
    })
  }
}
