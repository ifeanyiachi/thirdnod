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
  workspaceHighlightSettings,
  pointsTransactions,
} from './db/schema'
import {
  requireWorkspaceMember,
  requirePermission,
  requireWorkspaceManager,
} from './workspace-auth'
import { hasMinRole } from './permissions'
import { generateSlug } from './slug'
import { createNotification } from './notification.functions'
import {
  sendHighlightReceivedEmail,
  sendHighlightRejectedEmail,
} from './services/email-dispatch'

// ── Zod schemas ──────────────────────────────────────────────────────────

const highlightBaseSchema = z.object({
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

const createHighlightSchema = highlightBaseSchema.extend({
  scheduledAt: z.iso.datetime().optional(),
  pinDurationHours: z.number().int().min(0).max(168).optional(),
})

const updateHighlightSchema = highlightBaseSchema.partial().extend({
  slug: z.string(),
  highlightId: z.uuid(),
})

const highlightIdSchema = z.object({
  slug: z.string(),
  highlightId: z.uuid(),
})

const approvalActionSchema = z.object({
  slug: z.string(),
  highlightId: z.uuid(),
  action: z.enum(['approve', 'reject']),
  note: z.string().max(500).optional(),
})

const pinSchema = z.object({
  slug: z.string(),
  highlightId: z.uuid(),
  durationHours: z.number().int().min(1).max(168),
})

const settingsSchema = z.object({
  slug: z.string(),
  managersCanCreate: z.boolean().optional(),
  requireApproval: z.boolean().optional(),
  defaultPinDurationHours: z.number().int().min(0).max(168).optional(),
  maxPointsPerHighlight: z.number().int().min(0).max(100000).optional(),
  monthlyHighlightBudget: z.number().int().min(0).nullable().optional(),
  defaultDistributionMode: z.enum(['each', 'split']).optional(),
})

// ── Internal helpers ─────────────────────────────────────────────────────

async function getOrCreateSettings(workspaceId: string) {
  const [existing] = await db
    .select()
    .from(workspaceHighlightSettings)
    .where(eq(workspaceHighlightSettings.workspaceId, workspaceId))
    .limit(1)

  if (existing) return existing

  const [created] = await db
    .insert(workspaceHighlightSettings)
    .values({ workspaceId })
    .onConflictDoNothing()
    .returning()

  if (!created) {
    const [row] = await db
      .select()
      .from(workspaceHighlightSettings)
      .where(eq(workspaceHighlightSettings.workspaceId, workspaceId))
      .limit(1)
    return row!
  }

  return created
}

async function awardHighlightPoints(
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
      type: 'highlight_received',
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

// ── createHighlight ──────────────────────────────────────────────────────

export const createHighlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createHighlightSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, effectiveRole } = await requireWorkspaceManager(
      data.slug,
    )

    const settings = await getOrCreateSettings(workspace.id)

    if (!hasMinRole(effectiveRole, 'workspace_admin') && !settings.managersCanCreate) {
      throw new Error(
        'Managers are not permitted to create highlights in this workspace',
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
      throw new Error('Cannot highlight yourself')
    }

    const pts = data.pointsPerRecipient ?? 0
    const distributionMode =
      data.pointsDistributionMode ??
      settings.defaultDistributionMode ??
      'each'

    if (pts > 0) {
      if (pts > (settings.maxPointsPerHighlight ?? Infinity)) {
        throw new Error(
          `Points per recipient exceeds maximum of ${settings.maxPointsPerHighlight}`,
        )
      }
      const totalPoints =
        distributionMode === 'each' ? pts * recipients.length : pts
      if (settings.monthlyHighlightBudget !== null) {
        const remaining =
          (settings.monthlyHighlightBudget ?? 0) -
          (settings.monthlyHighlightBudgetUsed ?? 0)
        if (totalPoints > remaining) {
          throw new Error(
            `Insufficient highlight budget. Remaining: ${remaining} points`,
          )
        }
      }
    }

    const needsApproval =
      settings.requireApproval && !hasMinRole(effectiveRole, 'workspace_admin')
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
          postType: 'highlight',
          messageBody: data.messageBody,
          summary: data.summary || null,
          customization: data.customization ?? {},
          mediaUrl: data.heroImageUrl ?? null,
          mediaType: data.heroImageUrl ? 'image' : null,
          scheduledAt: isScheduled ? new Date(data.scheduledAt!) : null,
          publishedAt: status === 'published' ? now : null,
          pinnedUntil: status === 'published' ? pinnedUntil : null,
          approvalStatus,
          highlightBadgeId: data.badgeId ?? null,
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
        await awardHighlightPoints(tx, {
          workspaceId: workspace.id,
          nodId: id,
          recipients: recipients.map((r) => ({
            memberId: r.memberId,
            userId: r.userId,
          })),
          pointsPerRecipient: pts,
          distributionMode,
        })
        if (settings.monthlyHighlightBudget !== null) {
          const totalPoints =
            distributionMode === 'each' ? pts * recipients.length : pts
          await tx
            .update(workspaceHighlightSettings)
            .set({
              monthlyHighlightBudgetUsed: sql`${workspaceHighlightSettings.monthlyHighlightBudgetUsed} + ${totalPoints}`,
              updatedAt: now,
            })
            .where(
              eq(workspaceHighlightSettings.workspaceId, workspace.id),
            )
        }
      }

      return id
    })

    if (status === 'scheduled') {
      const { scheduleEvent } = await import('./event-queue')
      await scheduleEvent('highlight_publish', new Date(data.scheduledAt!), {
        highlightId: nodId,
        dedupeKey: nodId,
      }, 3, nodId).catch(() => {})
    }

    if (status === 'published' && pinnedUntil) {
      const { scheduleEvent } = await import('./event-queue')
      await scheduleEvent('highlight_unpin', pinnedUntil, {
        highlightId: nodId,
        dedupeKey: `unpin_${nodId}`,
      }, 3, `unpin_${nodId}`).catch(() => {})
    }

    if (status === 'published') {
      notifyHighlightPublished(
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
      notifyHighlightPending(
        workspace.id,
        workspace.slug,
        nodId,
        session.user.name || 'Someone',
        recipients.length,
      ).catch(console.error)
    }

    return { highlightId: nodId, slug: nodSlug, status, approvalStatus }
  })

// ── getHighlightById ─────────────────────────────────────────────────────

export const getHighlightById = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => highlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceMember(data.slug)

    const [highlight] = await db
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
        highlightBadgeId: nods.highlightBadgeId,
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
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!highlight) throw new Error('Highlight not found')

    if (
      highlight.status !== 'published' &&
      highlight.senderId !== session.user.id &&
      member.role !== 'workspace_admin'
    ) {
      throw new Error('Highlight not found')
    }

    const [highlightRecipients, valueTags, reactions] = await Promise.all([
      db
        .select({
          id: nodRecipients.id,
          recipientName: nodRecipients.recipientName,
          userId: nodRecipients.claimedByUserId,
          userImage: users.image,
        })
        .from(nodRecipients)
        .leftJoin(users, eq(users.id, nodRecipients.claimedByUserId))
        .where(eq(nodRecipients.nodId, highlight.id)),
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
        .where(eq(nodValueTags.nodId, highlight.id)),
      db
        .select({
          emoji: nodReactions.emoji,
          count: count(),
        })
        .from(nodReactions)
        .where(eq(nodReactions.nodId, highlight.id))
        .groupBy(nodReactions.emoji),
    ])

    return {
      ...highlight,
      recipients: highlightRecipients,
      valueTags,
      reactions,
    }
  })

// ── updateHighlight ──────────────────────────────────────────────────────

export const updateHighlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateHighlightSchema.parse(data))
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
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!existing) throw new Error('Highlight not found')
    if (existing.senderId !== session.user.id)
      throw new Error('Only the creator can edit')
    if (existing.status === 'published')
      throw new Error('Cannot edit a published highlight')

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
    if (data.badgeId !== undefined) updates.highlightBadgeId = data.badgeId
    if (data.pointsPerRecipient !== undefined)
      updates.pointsPerRecipient = data.pointsPerRecipient
    if (data.pointsDistributionMode !== undefined)
      updates.pointsDistributionMode = data.pointsDistributionMode

    await db.transaction(async (tx) => {
      await tx
        .update(nods)
        .set(updates)
        .where(eq(nods.id, data.highlightId))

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
          .where(eq(nodRecipients.nodId, data.highlightId))
        if (newRecipients.length > 0) {
          await tx.insert(nodRecipients).values(
            newRecipients.map((r) => ({
              nodId: data.highlightId,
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
          .where(eq(nodValueTags.nodId, data.highlightId))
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
                nodId: data.highlightId,
                workspaceValueId: vid,
              })),
            )
          }
        }
      }
    })

    return { highlightId: data.highlightId }
  })

// ── publishHighlight ─────────────────────────────────────────────────────

export const publishHighlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => highlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const [highlight] = await db
      .select()
      .from(nods)
      .where(
        and(
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          eq(nods.senderId, session.user.id),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!highlight) throw new Error('Highlight not found')
    if (highlight.status === 'published')
      throw new Error('Already published')
    if (highlight.approvalStatus === 'pending')
      throw new Error('Highlight is awaiting approval')
    if (highlight.approvalStatus === 'rejected')
      throw new Error(
        'Highlight was rejected. Edit and resubmit for approval.',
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
        .where(eq(nods.id, data.highlightId))

      const pts = highlight.pointsPerRecipient ?? 0
      if (pts > 0 && workspace.recognitionMode !== 'cash') {
        const highlightRecipients = await tx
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
          .where(eq(nodRecipients.nodId, data.highlightId))

        await awardHighlightPoints(tx, {
          workspaceId: workspace.id,
          nodId: data.highlightId,
          recipients: highlightRecipients,
          pointsPerRecipient: pts,
          distributionMode:
            highlight.pointsDistributionMode ?? 'each',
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
      .where(eq(nodRecipients.nodId, data.highlightId))

    if (pinnedUntil) {
      const { scheduleEvent } = await import('./event-queue')
      await scheduleEvent('highlight_unpin', pinnedUntil, {
        highlightId: data.highlightId,
        dedupeKey: `unpin_${data.highlightId}`,
      }, 3, `unpin_${data.highlightId}`).catch(() => {})
    }

    notifyHighlightPublished(
      workspace.id,
      workspace.slug,
      data.highlightId,
      session.user.name || 'Someone',
      recipientUsers
        .filter((r) => r.userId)
        .map((r) => ({ userId: r.userId!, name: r.recipientName, email: r.email ?? undefined })),
      highlight.pointsPerRecipient ?? 0,
    ).catch(console.error)

    return { highlightId: data.highlightId, status: 'published' as const }
  })

// ── scheduleHighlight ────────────────────────────────────────────────────

const scheduleSchema = z.object({
  slug: z.string(),
  highlightId: z.uuid(),
  scheduledAt: z.iso.datetime(),
})

export const scheduleHighlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => scheduleSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const scheduledDate = new Date(data.scheduledAt)
    if (scheduledDate <= new Date()) {
      throw new Error('Scheduled date must be in the future')
    }

    const [highlight] = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        status: nods.status,
      })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          eq(nods.senderId, session.user.id),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!highlight) throw new Error('Highlight not found')
    if (highlight.status === 'published')
      throw new Error('Cannot schedule a published highlight')

    await db
      .update(nods)
      .set({
        status: 'scheduled',
        scheduledAt: scheduledDate,
        updatedAt: new Date(),
      })
      .where(eq(nods.id, data.highlightId))

    const { scheduleEventIfNotExists } = await import('./event-queue')
    await scheduleEventIfNotExists('highlight_publish', scheduledDate, {
      highlightId: data.highlightId,
    }, data.highlightId).catch(() => {})

    return {
      highlightId: data.highlightId,
      status: 'scheduled' as const,
      scheduledAt: data.scheduledAt,
    }
  })

// ── handleHighlightApproval ──────────────────────────────────────────────

export const handleHighlightApproval = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => approvalActionSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requirePermission(data.slug, 'highlights.pending')

    const [highlight] = await db
      .select()
      .from(nods)
      .where(
        and(
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!highlight) throw new Error('Highlight not found')
    if (highlight.approvalStatus !== 'pending')
      throw new Error('Highlight is not pending approval')

    const now = new Date()

    if (data.action === 'approve') {
      const isScheduled =
        highlight.scheduledAt && highlight.scheduledAt > now
      const settings = await getOrCreateSettings(workspace.id)
      const pinHours = settings.defaultPinDurationHours ?? 72
      const publishTime = isScheduled ? highlight.scheduledAt! : now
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
          .where(eq(nods.id, data.highlightId))

        if (!isScheduled) {
          const pts = highlight.pointsPerRecipient ?? 0
          if (pts > 0 && workspace.recognitionMode !== 'cash') {
            const highlightRecipients = await tx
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
              .where(eq(nodRecipients.nodId, data.highlightId))

            await awardHighlightPoints(tx, {
              workspaceId: workspace.id,
              nodId: data.highlightId,
              recipients: highlightRecipients,
              pointsPerRecipient: pts,
              distributionMode:
                highlight.pointsDistributionMode ?? 'each',
            })
          }
        }
      })

      if (isScheduled) {
        const { scheduleEvent } = await import('./event-queue')
        await scheduleEvent('highlight_publish', highlight.scheduledAt!, {
          highlightId: data.highlightId,
          dedupeKey: data.highlightId,
        }, 3, data.highlightId).catch(() => {})
      } else if (pinnedUntil) {
        const { scheduleEvent } = await import('./event-queue')
        await scheduleEvent('highlight_unpin', pinnedUntil, {
          highlightId: data.highlightId,
          dedupeKey: `unpin_${data.highlightId}`,
        }, 3, `unpin_${data.highlightId}`).catch(() => {})
      }

      createNotification({
        userId: highlight.senderId!,
        type: 'highlight_approved',
        title: 'Your highlight was approved',
        body: 'Your highlight has been approved and is now live.',
        data: {
          workspaceId: workspace.id,
          workspaceSlug: workspace.slug,
          highlightId: data.highlightId,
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
          .where(eq(nodRecipients.nodId, data.highlightId))

        const senderName = await db
          .select({ name: users.name })
          .from(users)
          .where(eq(users.id, highlight.senderId!))
          .limit(1)

        notifyHighlightPublished(
          workspace.id,
          workspace.slug,
          data.highlightId,
          senderName[0]?.name || 'Someone',
          recipientUsers
            .filter((r) => r.userId)
            .map((r) => ({
              userId: r.userId!,
              name: r.recipientName,
              email: r.email ?? undefined,
            })),
          highlight.pointsPerRecipient ?? 0,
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
        .where(eq(nods.id, data.highlightId))

      createNotification({
        userId: highlight.senderId!,
        type: 'highlight_rejected',
        title: 'Your highlight was returned',
        body: data.note
          ? `Your highlight was returned for revision: ${data.note}`
          : 'Your highlight was returned for revision.',
        data: {
          workspaceId: workspace.id,
          workspaceSlug: workspace.slug,
          highlightId: data.highlightId,
          rejectionNote: data.note,
        },
      }).catch(console.error)

      if (highlight.senderId) {
        const [sender] = await db
          .select({ name: users.name, email: users.email })
          .from(users)
          .where(eq(users.id, highlight.senderId))
          .limit(1)
        if (sender?.email) {
          sendHighlightRejectedEmail({
            recipientEmail: sender.email,
            recipientName: sender.name || 'there',
            rejectionNote: data.note,
            workspaceSlug: workspace.slug,
            highlightId: data.highlightId,
          }).catch(console.error)
        }
      }
    }

    return { highlightId: data.highlightId, action: data.action }
  })

// ── getPendingHighlights ─────────────────────────────────────────────────

export const getPendingHighlights = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'highlights.pending')

    const highlights = await db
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
          eq(nods.postType, 'highlight'),
          sql`${nods.approvalStatus} = 'pending'`,
          isNull(nods.deletedAt),
        ),
      )
      .orderBy(desc(nods.createdAt))

    const highlightIds = highlights.map((s) => s.id)
    const allRecipients =
      highlightIds.length > 0
        ? await db
            .select({
              nodId: nodRecipients.nodId,
              recipientName: nodRecipients.recipientName,
              userId: nodRecipients.claimedByUserId,
            })
            .from(nodRecipients)
            .where(inArray(nodRecipients.nodId, highlightIds))
        : []

    const recipientsByNod = new Map<string, typeof allRecipients>()
    for (const r of allRecipients) {
      const list = recipientsByNod.get(r.nodId!) ?? []
      list.push(r)
      recipientsByNod.set(r.nodId!, list)
    }

    return highlights.map((s) => ({
      ...s,
      recipients: recipientsByNod.get(s.id) ?? [],
    }))
  })

export const getPendingHighlightCount = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, effectiveRole } = await requireWorkspaceMember(data.slug)
    if (!hasMinRole(effectiveRole, 'workspace_admin')) return { count: 0 }

    const [row] = await db
      .select({ value: count() })
      .from(nods)
      .where(
        and(
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          sql`${nods.approvalStatus} = 'pending'`,
          isNull(nods.deletedAt),
        ),
      )

    return { count: Number(row?.value ?? 0) }
  })

// ── pinHighlight / unpinHighlight ────────────────────────────────────────

export const pinHighlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => pinSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'highlights.pending')

    const now = new Date()
    const pinnedUntil = new Date(
      now.getTime() + data.durationHours * 60 * 60 * 1000,
    )

    const result = await db
      .update(nods)
      .set({ pinnedUntil, updatedAt: now })
      .where(
        and(
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
        ),
      )
      .returning({ id: nods.id })

    if (result.length === 0)
      throw new Error('Published highlight not found')

    const { scheduleEvent } = await import('./event-queue')
    await scheduleEvent('highlight_unpin', pinnedUntil, {
      highlightId: data.highlightId,
      dedupeKey: `unpin_${data.highlightId}`,
    }, 3, `unpin_${data.highlightId}`).catch(() => {})

    return {
      highlightId: data.highlightId,
      pinnedUntil: pinnedUntil.toISOString(),
    }
  })

export const unpinHighlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => highlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'highlights.pending')

    await db
      .update(nods)
      .set({ pinnedUntil: null, updatedAt: new Date() })
      .where(
        and(
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          isNull(nods.deletedAt),
        ),
      )

    return { highlightId: data.highlightId }
  })

// ── deleteHighlight ──────────────────────────────────────────────────────

export const deleteHighlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => highlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, effectiveRole } = await requireWorkspaceManager(
      data.slug,
    )

    const [highlight] = await db
      .select({ id: nods.id, senderId: nods.senderId })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!highlight) throw new Error('Highlight not found')
    if (
      highlight.senderId !== session.user.id &&
      !hasMinRole(effectiveRole, 'workspace_admin')
    ) {
      throw new Error(
        'Only the creator or an admin can delete a highlight',
      )
    }

    await db
      .update(nods)
      .set({
        deletedAt: new Date(),
        status: 'deleted',
        pinnedUntil: null,
      })
      .where(eq(nods.id, data.highlightId))

    return { highlightId: data.highlightId, deleted: true }
  })

// ── resubmitHighlight ───────────────────────────────────────────────────

export const resubmitHighlight = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => highlightIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const [highlight] = await db
      .select({
        id: nods.id,
        senderId: nods.senderId,
        approvalStatus: nods.approvalStatus,
      })
      .from(nods)
      .where(
        and(
          eq(nods.id, data.highlightId),
          eq(nods.workspaceId, workspace.id),
          eq(nods.postType, 'highlight'),
          isNull(nods.deletedAt),
        ),
      )
      .limit(1)

    if (!highlight) throw new Error('Highlight not found')
    if (highlight.senderId !== session.user.id)
      throw new Error('Only the creator can resubmit')
    if (highlight.approvalStatus !== 'rejected')
      throw new Error('Only rejected highlights can be resubmitted')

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
      .where(eq(nods.id, data.highlightId))

    const recipientCount = await db
      .select({ value: count() })
      .from(nodRecipients)
      .where(eq(nodRecipients.nodId, data.highlightId))

    notifyHighlightPending(
      workspace.id,
      workspace.slug,
      data.highlightId,
      session.user.name || 'Someone',
      Number(recipientCount[0]?.value ?? 0),
    ).catch(console.error)

    return { highlightId: data.highlightId, approvalStatus: 'pending' as const }
  })

// ── getHighlightComposerData ─────────────────────────────────────────────

export const getHighlightComposerData = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, effectiveRole } = await requireWorkspaceManager(data.slug)
    const settings = await getOrCreateSettings(workspace.id)

    if (!hasMinRole(effectiveRole, 'workspace_admin') && !settings.managersCanCreate) {
      throw new Error('Managers are not permitted to create highlights in this workspace')
    }

    return {
      requireApproval: !hasMinRole(effectiveRole, 'workspace_admin') && (settings.requireApproval ?? false),
      defaultPinDurationHours: settings.defaultPinDurationHours ?? 72,
      maxPointsPerHighlight: settings.maxPointsPerHighlight ?? 1000,
      monthlyHighlightBudget: settings.monthlyHighlightBudget,
      monthlyHighlightBudgetUsed: settings.monthlyHighlightBudgetUsed ?? 0,
      defaultDistributionMode: (settings.defaultDistributionMode ?? 'each') as 'each' | 'split',
      recognitionMode: workspace.recognitionMode,
    }
  })

// ── getHighlightSettings / updateHighlightSettings ───────────────────────

export const getHighlightSettings = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'highlights.pending')
    return getOrCreateSettings(workspace.id)
  })

export const updateHighlightSettings = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => settingsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'highlights.pending')
    const { slug: _slug, ...updates } = data

    await db
      .insert(workspaceHighlightSettings)
      .values({
        workspaceId: workspace.id,
        ...updates,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: workspaceHighlightSettings.workspaceId,
        set: { ...updates, updatedAt: new Date() },
      })

    return getOrCreateSettings(workspace.id)
  })

// ── Notification helpers ─────────────────────────────────────────────────

async function notifyHighlightPublished(
  workspaceId: string,
  workspaceSlug: string,
  highlightId: string,
  senderName: string,
  recipients: Array<{ userId: string; name: string; email?: string }>,
  pointsAwarded: number,
) {
  const recipientNames = recipients.map((r) => r.name)

  for (const r of recipients) {
    await createNotification({
      userId: r.userId,
      type: 'highlight_received',
      title: "You've been highlighted!",
      body: `${senderName} highlighted you${pointsAwarded > 0 ? ` and awarded ${pointsAwarded} points` : ''}.`,
      data: {
        workspaceId,
        workspaceSlug,
        highlightId,
        senderName,
        recipientNames,
        pointsAwarded: pointsAwarded > 0 ? pointsAwarded : undefined,
      },
    })

    if (r.email) {
      sendHighlightReceivedEmail({
        recipientEmail: r.email,
        recipientName: r.name,
        senderName,
        workspaceSlug,
        highlightId,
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
      type: 'highlight_published',
      title: 'New Highlight',
      body: `${senderName} highlighted ${summary}.`,
      data: { workspaceId, workspaceSlug, highlightId, senderName },
    })
  }
}

async function notifyHighlightPending(
  workspaceId: string,
  workspaceSlug: string,
  highlightId: string,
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
      type: 'highlight_pending',
      title: 'Highlight needs approval',
      body: `${creatorName} submitted a highlight for ${recipientCount} recipient${recipientCount > 1 ? 's' : ''}.`,
      data: {
        workspaceId,
        workspaceSlug,
        highlightId,
        creatorName,
        recipientCount,
      },
    })
  }
}
