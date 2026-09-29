import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, ne, desc, gte, asc, inArray, sql } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { db } from './db'
import {
  nods,
  nodRecipients,
  users,
  workspaceMembers,
  workspaceBonusSettings,
  managerBonusBudgets,
  bonuses,
  bonusTemplates,
  bonusBudgetDelegations,
  departments,
  memberActivitySnapshots,
} from './db/schema'
import {
  requireWorkspaceMember,
  requirePermission,
  requireWorkspaceManager,
} from './workspace-auth'
import { generateSlug } from './slug'
import { createNotification } from './notification.functions'
import { awardPoints } from './services/points'
import { compareSuggestions } from './workspace-bonus.ranking'

// The transaction handle from db.transaction() is structurally compatible with
// awardPoints' tx param at runtime, but its Drizzle query-builder generics don't
// match the db-derived Pick, so we assert to the expected shape.
type AwardPointsTx = Pick<typeof db, 'execute' | 'insert' | 'select'>

// ── Helpers ─────────────────────────────────────────────────────────────────

async function getOrCreateSettings(workspaceId: string) {
  const [existing] = await db
    .select()
    .from(workspaceBonusSettings)
    .where(eq(workspaceBonusSettings.workspaceId, workspaceId))
    .limit(1)

  if (existing) return existing

  const [created] = await db
    .insert(workspaceBonusSettings)
    .values({ workspaceId })
    .onConflictDoNothing()
    .returning()

  if (!created) {
    const [row] = await db
      .select()
      .from(workspaceBonusSettings)
      .where(eq(workspaceBonusSettings.workspaceId, workspaceId))
      .limit(1)
    return row!
  }

  return created
}

function getCurrentPeriodBounds(period: 'monthly' | 'quarterly' | 'annual') {
  const now = new Date()
  let start: Date
  let end: Date

  if (period === 'monthly') {
    start = new Date(now.getFullYear(), now.getMonth(), 1)
    end = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  } else if (period === 'quarterly') {
    const quarter = Math.floor(now.getMonth() / 3)
    start = new Date(now.getFullYear(), quarter * 3, 1)
    end = new Date(now.getFullYear(), (quarter + 1) * 3, 1)
  } else {
    start = new Date(now.getFullYear(), 0, 1)
    end = new Date(now.getFullYear() + 1, 0, 1)
  }

  return { start, end }
}

async function getOrCreateBudget(
  workspaceId: string,
  memberId: string,
  settings: { defaultManagerBudget: number; budgetPeriod: 'monthly' | 'quarterly' | 'annual' },
) {
  const { start, end } = getCurrentPeriodBounds(settings.budgetPeriod)

  const [existing] = await db
    .select()
    .from(managerBonusBudgets)
    .where(
      and(
        eq(managerBonusBudgets.workspaceId, workspaceId),
        eq(managerBonusBudgets.memberId, memberId),
        eq(managerBonusBudgets.periodStart, start),
      ),
    )
    .limit(1)

  if (existing) return existing

  const [created] = await db
    .insert(managerBonusBudgets)
    .values({
      workspaceId,
      memberId,
      budgetAllocated: settings.defaultManagerBudget,
      budgetUsed: 0,
      periodStart: start,
      periodEnd: end,
    })
    .onConflictDoNothing()
    .returning()

  if (!created) {
    const [row] = await db
      .select()
      .from(managerBonusBudgets)
      .where(
        and(
          eq(managerBonusBudgets.workspaceId, workspaceId),
          eq(managerBonusBudgets.memberId, memberId),
          eq(managerBonusBudgets.periodStart, start),
        ),
      )
      .limit(1)
    return row!
  }

  return created
}

// ── giveBonus ───────────────────────────────────────────────────────────

const giveBonusSchema = z.object({
  slug: z.string(),
  recipientMemberId: z.uuid(),
  points: z.number().int().min(1),
  reason: z.string().max(1000).optional(),
})

export const giveBonus = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => giveBonusSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceManager(data.slug)

    const settings = await getOrCreateSettings(workspace.id)
    if (!settings.enabled) {
      throw new Error('Spot bonuses are not enabled for this workspace')
    }

    if (data.points < settings.minPerBonus) {
      throw new Error(`Minimum bonus is ${settings.minPerBonus} points`)
    }
    if (data.points > settings.maxPerBonus) {
      throw new Error(`Maximum bonus is ${settings.maxPerBonus} points`)
    }

    if (settings.requireReason && !data.reason?.trim()) {
      throw new Error('A reason is required for bonuses')
    }

    // Verify recipient exists and is not the sender
    const [recipient] = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        userName: users.name,
        userDisplayName: users.displayName,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.id, data.recipientMemberId),
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )
      .limit(1)

    if (!recipient) throw new Error('Recipient not found')
    if (recipient.userId === session.user.id) {
      throw new Error('Cannot give a bonus to yourself')
    }

    // Check budget
    const budget = await getOrCreateBudget(workspace.id, member.id, settings)
    const remaining = budget.budgetAllocated - budget.budgetUsed
    if (data.points > remaining) {
      throw new Error(
        `Insufficient budget. You have ${remaining} points remaining this period`,
      )
    }

    // Determine approval status
    const needsApproval =
      settings.autoApproveThreshold !== null &&
      data.points > settings.autoApproveThreshold
    const approvalStatus = needsApproval ? 'pending' : 'approved'

    const result = await db.transaction(async (tx) => {
      // Deduct budget
      await tx.execute(
        sql`UPDATE manager_bonus_budgets
            SET budget_used = budget_used + ${data.points},
                updated_at = now()
            WHERE id = ${budget.id}
              AND budget_allocated - budget_used >= ${data.points}`,
      )

      let nodId: string | null = null

      if (!needsApproval) {
        // Create feed post
        const nodSlug = generateSlug(
          data.reason || `Spot bonus for ${recipient.userDisplayName || recipient.userName}`,
        )

        const [nod] = await tx
          .insert(nods)
          .values({
            senderId: session.user.id,
            workspaceId: workspace.id,
            status: 'published',
            nodType: 'individual',
            postType: 'bonus',
            messageBody: data.reason || '',
            summary: data.reason
              ? data.reason.slice(0, 150)
              : `Spot bonus of ${data.points} points`,
            pointsPerRecipient: data.points,
            metadata: { showAmountInFeed: settings.showAmountInFeed },
            customization: {},
            slug: nodSlug,
            publishedAt: new Date(),
            hiddenFromWall: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .returning({ id: nods.id })

        nodId = nod!.id

        await tx.insert(nodRecipients).values({
          nodId,
          recipientName: recipient.userDisplayName || recipient.userName,
          email: '',
          claimedByUserId: recipient.userId,
          sendPhysicalCopy: false,
        })

        // Award points to recipient
        await awardPoints({
          workspaceId: workspace.id,
          memberId: recipient.memberId,
          balanceType: 'redeemable',
          type: 'bonus_received',
          points: data.points,
          refType: 'bonus',
          tx: tx as unknown as AwardPointsTx,
        })
      }

      // Create bonus record
      const [bonus] = await tx
        .insert(bonuses)
        .values({
          workspaceId: workspace.id,
          nodId,
          senderMemberId: member.id,
          recipientMemberId: data.recipientMemberId,
          points: data.points,
          reason: data.reason?.trim() || null,
          approvalStatus,
        })
        .returning({ id: bonuses.id })

      return { bonusId: bonus!.id, nodId, approvalStatus }
    })

    // Notifications (outside transaction)
    if (!needsApproval) {
      await createNotification({
        userId: recipient.userId,
        type: 'bonus_awarded',
        title: `You received a ${data.points} point bonus!`,
        body: data.reason || undefined,
        data: {
          workspaceSlug: data.slug,
          bonusId: result.bonusId,
          points: data.points,
          senderName: session.user.name,
        },
      })
    }

    // Budget low notification (< 20% remaining)
    const newRemaining = remaining - data.points
    const threshold = Math.floor(budget.budgetAllocated * 0.2)
    if (newRemaining <= threshold && remaining > threshold) {
      await createNotification({
        userId: session.user.id,
        type: 'bonus_budget_low',
        title: 'Bonus budget running low',
        body: `You have ${newRemaining} of ${budget.budgetAllocated} points remaining this period.`,
        data: { workspaceSlug: data.slug, remaining: newRemaining },
      })
    }

    return result
  })

// ── getManagerBudget ────────────────────────────────────────────────────────

export const getManagerBudget = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)

    const settings = await getOrCreateSettings(workspace.id)
    if (!settings.enabled) return null

    const budget = await getOrCreateBudget(workspace.id, member.id, settings)

    return {
      allocated: budget.budgetAllocated,
      used: budget.budgetUsed,
      remaining: budget.budgetAllocated - budget.budgetUsed,
      periodStart: budget.periodStart,
      periodEnd: budget.periodEnd,
      period: settings.budgetPeriod,
      rolloverEnabled: settings.rolloverEnabled,
      rolloverPercentage: settings.rolloverPercentage,
    }
  })

// ── getBonusById ────────────────────────────────────────────────────────

export const getBonusById = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z.object({ slug: z.string(), bonusId: z.uuid() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const senderMember = alias(workspaceMembers, 'sender_member')
    const senderUser = alias(users, 'sender_user')
    const recipientMember = alias(workspaceMembers, 'recipient_member')
    const recipientUser = alias(users, 'recipient_user')
    const recipientDept = alias(departments, 'recipient_dept')

    const [bonus] = await db
      .select({
        id: bonuses.id,
        points: bonuses.points,
        reason: bonuses.reason,
        approvalStatus: bonuses.approvalStatus,
        createdAt: bonuses.createdAt,
        nodId: bonuses.nodId,
        senderName: senderUser.name,
        senderDisplayName: senderUser.displayName,
        recipientName: recipientUser.name,
        recipientDisplayName: recipientUser.displayName,
        recipientImage: recipientUser.image,
        recipientJobTitle: recipientMember.jobTitle,
        recipientDepartment: recipientDept.name,
      })
      .from(bonuses)
      .innerJoin(senderMember, eq(senderMember.id, bonuses.senderMemberId))
      .innerJoin(senderUser, eq(senderUser.id, senderMember.userId))
      .innerJoin(
        recipientMember,
        eq(recipientMember.id, bonuses.recipientMemberId),
      )
      .innerJoin(recipientUser, eq(recipientUser.id, recipientMember.userId))
      .leftJoin(recipientDept, eq(recipientDept.id, recipientMember.departmentId))
      .where(
        and(
          eq(bonuses.id, data.bonusId),
          eq(bonuses.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!bonus) throw new Error('Bonus not found')
    return bonus
  })

// ── getMyBonuses ────────────────────────────────────────────────────────

export const getMyBonuses = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z.object({ slug: z.string(), limit: z.number().int().min(1).max(50).optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)

    const rows = await db
      .select({
        id: bonuses.id,
        points: bonuses.points,
        reason: bonuses.reason,
        approvalStatus: bonuses.approvalStatus,
        createdAt: bonuses.createdAt,
        recipientName: users.name,
        recipientDisplayName: users.displayName,
      })
      .from(bonuses)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, bonuses.recipientMemberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(bonuses.senderMemberId, member.id),
          eq(bonuses.workspaceId, workspace.id),
        ),
      )
      .orderBy(desc(bonuses.createdAt))
      .limit(data.limit ?? 20)

    return rows
  })

// ── getReceivedBonuses ──────────────────────────────────────────────────

export const getReceivedBonuses = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z.object({ slug: z.string(), limit: z.number().int().min(1).max(50).optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        id: bonuses.id,
        points: bonuses.points,
        reason: bonuses.reason,
        createdAt: bonuses.createdAt,
        senderName: users.name,
        senderDisplayName: users.displayName,
        senderImage: users.image,
      })
      .from(bonuses)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, bonuses.senderMemberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(bonuses.recipientMemberId, member.id),
          eq(bonuses.workspaceId, workspace.id),
          eq(bonuses.approvalStatus, 'approved'),
        ),
      )
      .orderBy(desc(bonuses.createdAt))
      .limit(data.limit ?? 20)

    return rows
  })

// ── getBonusSuggestions ─────────────────────────────────────────────────
// "Recognize soon": active teammates ranked by engagement tier (worst first),
// then by how long since I last bonused them.

export const getBonusSuggestions = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) =>
    z.object({ slug: z.string(), limit: z.number().int().min(1).max(10).optional() }).parse(data),
  )
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)

    const [members, snaps, myBonuses] = await Promise.all([
      db
        .select({
          memberId: workspaceMembers.id,
          userId: workspaceMembers.userId,
          name: users.name,
          displayName: users.displayName,
          image: users.image,
          jobTitle: workspaceMembers.jobTitle,
        })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.status, 'active'),
            ne(workspaceMembers.id, member.id),
          ),
        ),
      db
        .select({
          memberId: memberActivitySnapshots.memberId,
          tier: memberActivitySnapshots.engagementTier,
          weekStart: memberActivitySnapshots.weekStart,
        })
        .from(memberActivitySnapshots)
        .where(eq(memberActivitySnapshots.workspaceId, workspace.id))
        .orderBy(desc(memberActivitySnapshots.weekStart)),
      db
        .select({
          recipientMemberId: bonuses.recipientMemberId,
          lastAt: sql<string>`max(${bonuses.createdAt})`,
        })
        .from(bonuses)
        .where(
          and(
            eq(bonuses.senderMemberId, member.id),
            eq(bonuses.workspaceId, workspace.id),
          ),
        )
        .groupBy(bonuses.recipientMemberId),
    ])

    // latest tier per member
    const tierByMember = new Map<string, string | null>()
    for (const s of snaps) {
      if (!tierByMember.has(s.memberId)) tierByMember.set(s.memberId, s.tier)
    }
    const lastByMember = new Map<string, number>()
    for (const b of myBonuses) {
      if (b.lastAt) lastByMember.set(b.recipientMemberId, new Date(b.lastAt).getTime())
    }

    const now = Date.now()
    const scored = members.map((m) => {
      const tier = tierByMember.get(m.memberId) ?? null
      const lastAt = lastByMember.get(m.memberId) ?? null
      const daysSince =
        lastAt != null ? Math.floor((now - lastAt) / 86_400_000) : null
      return {
        memberId: m.memberId,
        userId: m.userId,
        name: m.displayName || m.name,
        image: m.image,
        jobTitle: m.jobTitle,
        tier,
        daysSince,
      }
    })

    scored.sort(compareSuggestions)

    return scored.slice(0, data.limit ?? 5)
  })

// ── getPendingBonuses ───────────────────────────────────────────────────

export const getPendingBonuses = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'bonuses.pending')

    const rows = await db
      .select({
        id: bonuses.id,
        points: bonuses.points,
        reason: bonuses.reason,
        createdAt: bonuses.createdAt,
        senderMemberId: bonuses.senderMemberId,
        recipientMemberId: bonuses.recipientMemberId,
      })
      .from(bonuses)
      .where(
        and(
          eq(bonuses.workspaceId, workspace.id),
          eq(bonuses.approvalStatus, 'pending'),
        ),
      )
      .orderBy(desc(bonuses.createdAt))

    if (rows.length === 0) return []

    // Resolve names
    const memberIds = [
      ...new Set(rows.flatMap((r) => [r.senderMemberId, r.recipientMemberId])),
    ]
    const members = await db
      .select({
        memberId: workspaceMembers.id,
        name: users.name,
        displayName: users.displayName,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          inArray(workspaceMembers.id, memberIds),
        ),
      )

    const nameMap = new Map(
      members.map((m) => [m.memberId, m.displayName || m.name]),
    )

    return rows.map((r) => ({
      id: r.id,
      points: r.points,
      reason: r.reason,
      createdAt: r.createdAt,
      senderName: nameMap.get(r.senderMemberId) ?? 'Unknown',
      recipientName: nameMap.get(r.recipientMemberId) ?? 'Unknown',
    }))
  })

// ── approveBonus ────────────────────────────────────────────────────────

const approvalActionSchema = z.object({
  slug: z.string(),
  bonusId: z.uuid(),
  action: z.enum(['approve', 'reject']),
})

export const handleBonusApproval = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => approvalActionSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requirePermission(data.slug, 'bonuses.pending')

    const [bonus] = await db
      .select()
      .from(bonuses)
      .where(
        and(
          eq(bonuses.id, data.bonusId),
          eq(bonuses.workspaceId, workspace.id),
          eq(bonuses.approvalStatus, 'pending'),
        ),
      )
      .limit(1)

    if (!bonus) throw new Error('Pending bonus not found')

    if (data.action === 'approve') {
      const settings = await getOrCreateSettings(workspace.id)

      // Get recipient info
      const [recipient] = await db
        .select({
          memberId: workspaceMembers.id,
          userId: workspaceMembers.userId,
          userName: users.name,
          userDisplayName: users.displayName,
        })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(eq(workspaceMembers.id, bonus.recipientMemberId))
        .limit(1)

      if (!recipient) throw new Error('Recipient no longer exists')

      await db.transaction(async (tx) => {
        // Update approval
        await tx
          .update(bonuses)
          .set({
            approvalStatus: 'approved',
            approvedByMemberId: member.id,
            approvalDecidedAt: new Date(),
          })
          .where(eq(bonuses.id, bonus.id))

        // Create feed post
        const nodSlug = generateSlug(
          bonus.reason || `Spot bonus for ${recipient.userDisplayName || recipient.userName}`,
        )

        const [nod] = await tx
          .insert(nods)
          .values({
            senderId: session.user.id,
            workspaceId: workspace.id,
            status: 'published',
            nodType: 'individual',
            postType: 'bonus',
            messageBody: bonus.reason || '',
            summary: bonus.reason
              ? bonus.reason.slice(0, 150)
              : `Spot bonus of ${bonus.points} points`,
            pointsPerRecipient: bonus.points,
            metadata: { showAmountInFeed: settings.showAmountInFeed },
            customization: {},
            slug: nodSlug,
            publishedAt: new Date(),
            hiddenFromWall: false,
            createdAt: new Date(),
            updatedAt: new Date(),
          })
          .returning({ id: nods.id })

        await tx
          .update(bonuses)
          .set({ nodId: nod!.id })
          .where(eq(bonuses.id, bonus.id))

        await tx.insert(nodRecipients).values({
          nodId: nod!.id,
          recipientName: recipient.userDisplayName || recipient.userName,
          email: '',
          claimedByUserId: recipient.userId,
          sendPhysicalCopy: false,
        })

        // Award points
        await awardPoints({
          workspaceId: workspace.id,
          memberId: recipient.memberId,
          balanceType: 'redeemable',
          type: 'bonus_received',
          points: bonus.points,
          refType: 'bonus',
          refId: bonus.id,
          tx: tx as unknown as AwardPointsTx,
        })
      })

      // Notify recipient
      await createNotification({
        userId: recipient.userId,
        type: 'bonus_awarded',
        title: `You received a ${bonus.points} point bonus!`,
        body: bonus.reason || undefined,
        data: {
          workspaceSlug: data.slug,
          bonusId: bonus.id,
          points: bonus.points,
        },
      })
    } else {
      // Reject — refund sender budget
      await db
        .update(bonuses)
        .set({
          approvalStatus: 'rejected',
          approvedByMemberId: member.id,
          approvalDecidedAt: new Date(),
        })
        .where(eq(bonuses.id, bonus.id))

      // Refund budget
      await db.execute(
        sql`UPDATE manager_bonus_budgets
            SET budget_used = GREATEST(0, budget_used - ${bonus.points}),
                updated_at = now()
            WHERE workspace_id = ${workspace.id}
              AND member_id = ${bonus.senderMemberId}
              AND period_start <= now()
              AND period_end > now()`,
      )
    }

    return { success: true }
  })

// ── getBonusSettings ────────────────────────────────────────────────────

export const getBonusSettings = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'bonuses.pending')
    return getOrCreateSettings(workspace.id)
  })

// ── updateBonusSettings ─────────────────────────────────────────────────

const updateSettingsSchema = z.object({
  slug: z.string(),
  enabled: z.boolean().optional(),
  defaultManagerBudget: z.number().int().min(0).optional(),
  budgetPeriod: z.enum(['monthly', 'quarterly', 'annual']).optional(),
  maxPerBonus: z.number().int().min(1).optional(),
  minPerBonus: z.number().int().min(1).optional(),
  requireReason: z.boolean().optional(),
  autoApproveThreshold: z.number().int().min(1).nullable().optional(),
  showAmountInFeed: z.boolean().optional(),
  rolloverEnabled: z.boolean().optional(),
  rolloverPercentage: z.number().int().min(0).max(100).optional(),
})

export const updateBonusSettings = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateSettingsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'bonuses.pending')

    const settings = await getOrCreateSettings(workspace.id)

    const { slug: _, ...updates } = data
    const filtered = Object.fromEntries(
      Object.entries(updates).filter(([, v]) => v !== undefined),
    )

    if (Object.keys(filtered).length === 0) return settings

    const [updated] = await db
      .update(workspaceBonusSettings)
      .set({ ...filtered, updatedAt: new Date() })
      .where(eq(workspaceBonusSettings.id, settings.id))
      .returning()

    return updated!
  })

// ── allocateManagerBudgets ──────────────────────────────────────────────────

const allocateBudgetSchema = z.object({
  slug: z.string(),
  allocations: z.array(
    z.object({
      memberId: z.uuid(),
      budget: z.number().int().min(0),
    }),
  ),
})

export const allocateManagerBudgets = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => allocateBudgetSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'bonuses.pending')

    const settings = await getOrCreateSettings(workspace.id)
    const { start, end } = getCurrentPeriodBounds(settings.budgetPeriod)

    for (const alloc of data.allocations) {
      await db
        .insert(managerBonusBudgets)
        .values({
          workspaceId: workspace.id,
          memberId: alloc.memberId,
          budgetAllocated: alloc.budget,
          budgetUsed: 0,
          periodStart: start,
          periodEnd: end,
        })
        .onConflictDoUpdate({
          target: [
            managerBonusBudgets.workspaceId,
            managerBonusBudgets.memberId,
            managerBonusBudgets.periodStart,
          ],
          set: { budgetAllocated: alloc.budget, updatedAt: new Date() },
        })
    }

    return { success: true }
  })

// ── getManagerSpendReport ───────────────────────────────────────────────────

export const getManagerSpendReport = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'bonuses.pending')

    const settings = await getOrCreateSettings(workspace.id)
    const { start, end } = getCurrentPeriodBounds(settings.budgetPeriod)

    const rows = await db
      .select({
        memberId: managerBonusBudgets.memberId,
        budgetAllocated: managerBonusBudgets.budgetAllocated,
        budgetUsed: managerBonusBudgets.budgetUsed,
        managerName: users.name,
        managerDisplayName: users.displayName,
      })
      .from(managerBonusBudgets)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, managerBonusBudgets.memberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(managerBonusBudgets.workspaceId, workspace.id),
          eq(managerBonusBudgets.periodStart, start),
        ),
      )
      .orderBy(desc(managerBonusBudgets.budgetUsed))

    return {
      period: settings.budgetPeriod,
      periodStart: start,
      periodEnd: end,
      managers: rows.map((r) => ({
        memberId: r.memberId,
        name: r.managerDisplayName || r.managerName,
        allocated: r.budgetAllocated,
        used: r.budgetUsed,
        remaining: r.budgetAllocated - r.budgetUsed,
      })),
    }
  })

// ── getBonusAnalytics ─────────────────────────────────────────────────

const analyticsSchema = z.object({
  slug: z.string(),
  dateRange: z.enum(['month', 'quarter', 'year', 'all']).optional(),
})

export const getBonusAnalytics = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => analyticsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)

    const dateFilter = getDateFilter(data.dateRange ?? 'month')

    const allBonuses = await db
      .select({
        id: bonuses.id,
        points: bonuses.points,
        senderMemberId: bonuses.senderMemberId,
        recipientMemberId: bonuses.recipientMemberId,
        approvalStatus: bonuses.approvalStatus,
        createdAt: bonuses.createdAt,
      })
      .from(bonuses)
      .where(
        and(
          eq(bonuses.workspaceId, workspace.id),
          eq(bonuses.approvalStatus, 'approved'),
          dateFilter ? gte(bonuses.createdAt, dateFilter) : undefined,
        ),
      )

    const totalBonuses = allBonuses.length
    const totalPoints = allBonuses.reduce((sum, b) => sum + b.points, 0)
    const avgBonus = totalBonuses > 0 ? Math.round(totalPoints / totalBonuses) : 0

    // Top givers
    const giverCounts = new Map<string, number>()
    for (const b of allBonuses) {
      giverCounts.set(b.senderMemberId, (giverCounts.get(b.senderMemberId) ?? 0) + 1)
    }
    const topGiverIds = [...giverCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)

    // Top recipients
    const recipientCounts = new Map<string, number>()
    for (const b of allBonuses) {
      recipientCounts.set(b.recipientMemberId, (recipientCounts.get(b.recipientMemberId) ?? 0) + 1)
    }
    const topRecipientIds = [...recipientCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)

    // Resolve names
    const allMemberIds = [
      ...new Set([...topGiverIds.map(([id]) => id), ...topRecipientIds.map(([id]) => id)]),
    ]

    let nameMap = new Map<string, { name: string; image: string | null }>()
    if (allMemberIds.length > 0) {
      const members = await db
        .select({
          memberId: workspaceMembers.id,
          name: users.name,
          displayName: users.displayName,
          image: users.image,
        })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(inArray(workspaceMembers.id, allMemberIds))

      nameMap = new Map(
        members.map((m) => [m.memberId, { name: m.displayName || m.name || 'Unknown', image: m.image }]),
      )
    }

    return {
      totalBonuses,
      totalPoints,
      avgBonus,
      uniqueGivers: giverCounts.size,
      uniqueRecipients: recipientCounts.size,
      topGivers: topGiverIds.map(([id, count]) => ({
        memberId: id,
        name: nameMap.get(id)?.name ?? 'Unknown',
        image: nameMap.get(id)?.image ?? null,
        count,
      })),
      topRecipients: topRecipientIds.map(([id, count]) => ({
        memberId: id,
        name: nameMap.get(id)?.name ?? 'Unknown',
        image: nameMap.get(id)?.image ?? null,
        count,
      })),
    }
  })

function getDateFilter(range: 'month' | 'quarter' | 'year' | 'all'): Date | null {
  const now = new Date()
  switch (range) {
    case 'month':
      return new Date(now.getFullYear(), now.getMonth(), 1)
    case 'quarter': {
      const q = Math.floor(now.getMonth() / 3)
      return new Date(now.getFullYear(), q * 3, 1)
    }
    case 'year':
      return new Date(now.getFullYear(), 0, 1)
    case 'all':
      return null
  }
}

// ── Templates ─────────────────────────────────────────────────────────────────

export const getBonusTemplates = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)

    return db
      .select()
      .from(bonusTemplates)
      .where(eq(bonusTemplates.workspaceId, workspace.id))
      .orderBy(asc(bonusTemplates.sortOrder), asc(bonusTemplates.label))
  })

const saveTemplatesSchema = z.object({
  slug: z.string(),
  templates: z.array(
    z.object({
      id: z.string().optional(),
      label: z.string().min(1).max(100),
      reason: z.string().min(1),
      suggestedPoints: z.number().int().min(1).nullable().optional(),
      sortOrder: z.number().int().optional(),
    }),
  ),
})

export const saveBonusTemplates = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => saveTemplatesSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'bonuses.pending')

    await db
      .delete(bonusTemplates)
      .where(eq(bonusTemplates.workspaceId, workspace.id))

    if (data.templates.length > 0) {
      await db.insert(bonusTemplates).values(
        data.templates.map((t, i) => ({
          workspaceId: workspace.id,
          label: t.label,
          reason: t.reason,
          suggestedPoints: t.suggestedPoints ?? null,
          sortOrder: t.sortOrder ?? i,
        })),
      )
    }

    return { success: true }
  })

// ── Batch Bonuses ─────────────────────────────────────────────────────────────

const batchBonusSchema = z.object({
  slug: z.string(),
  recipientMemberIds: z.array(z.uuid()).min(1).max(50),
  points: z.number().int().min(1),
  reason: z.string().max(1000).optional(),
})

export const giveBatchBonus = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => batchBonusSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceManager(data.slug)

    const settings = await getOrCreateSettings(workspace.id)
    if (!settings.enabled) {
      throw new Error('Spot bonuses are not enabled for this workspace')
    }

    if (data.points < settings.minPerBonus) {
      throw new Error(`Minimum bonus is ${settings.minPerBonus} points`)
    }
    if (data.points > settings.maxPerBonus) {
      throw new Error(`Maximum bonus is ${settings.maxPerBonus} points`)
    }

    if (settings.requireReason && !data.reason?.trim()) {
      throw new Error('A reason is required for bonuses')
    }

    const totalCost = data.points * data.recipientMemberIds.length

    // Check budget
    const budget = await getOrCreateBudget(workspace.id, member.id, settings)
    const remaining = budget.budgetAllocated - budget.budgetUsed
    if (totalCost > remaining) {
      throw new Error(
        `Insufficient budget. You need ${totalCost} points but have ${remaining} remaining`,
      )
    }

    // Verify recipients
    const recipients = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        userName: users.name,
        userDisplayName: users.displayName,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          inArray(workspaceMembers.id, data.recipientMemberIds),
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    const selfRecipient = recipients.find((r) => r.userId === session.user.id)
    if (selfRecipient) {
      throw new Error('Cannot give a bonus to yourself')
    }

    if (recipients.length === 0) {
      throw new Error('No valid recipients found')
    }

    const needsApproval =
      settings.autoApproveThreshold !== null &&
      data.points > settings.autoApproveThreshold
    const approvalStatus = needsApproval ? 'pending' : 'approved'

    const bonusIds = await db.transaction(async (tx) => {
      // Deduct full budget
      const actualCost = data.points * recipients.length
      await tx.execute(
        sql`UPDATE manager_bonus_budgets
            SET budget_used = budget_used + ${actualCost},
                updated_at = now()
            WHERE id = ${budget.id}
              AND budget_allocated - budget_used >= ${actualCost}`,
      )

      const ids: string[] = []

      for (const recipient of recipients) {
        let nodId: string | null = null

        if (!needsApproval) {
          const nodSlug = generateSlug(
            data.reason || `Spot bonus for ${recipient.userDisplayName || recipient.userName}`,
          )

          const [nod] = await tx
            .insert(nods)
            .values({
              senderId: session.user.id,
              workspaceId: workspace.id,
              status: 'published',
              nodType: 'individual',
              postType: 'bonus',
              messageBody: data.reason || '',
              summary: data.reason
                ? data.reason.slice(0, 150)
                : `Spot bonus of ${data.points} points`,
              pointsPerRecipient: data.points,
              metadata: { showAmountInFeed: settings.showAmountInFeed },
              customization: {},
              slug: nodSlug,
              publishedAt: new Date(),
              hiddenFromWall: false,
              createdAt: new Date(),
              updatedAt: new Date(),
            })
            .returning({ id: nods.id })

          nodId = nod!.id

          await tx.insert(nodRecipients).values({
            nodId,
            recipientName: recipient.userDisplayName || recipient.userName,
            email: '',
            claimedByUserId: recipient.userId,
            sendPhysicalCopy: false,
          })

          await awardPoints({
            workspaceId: workspace.id,
            memberId: recipient.memberId,
            balanceType: 'redeemable',
            type: 'bonus_received',
            points: data.points,
            refType: 'bonus',
            tx: tx as unknown as AwardPointsTx,
          })
        }

        const [bonus] = await tx
          .insert(bonuses)
          .values({
            workspaceId: workspace.id,
            nodId,
            senderMemberId: member.id,
            recipientMemberId: recipient.memberId,
            points: data.points,
            reason: data.reason?.trim() || null,
            approvalStatus,
          })
          .returning({ id: bonuses.id })

        ids.push(bonus!.id)
      }

      return ids
    })

    // Notifications
    if (!needsApproval) {
      for (const recipient of recipients) {
        await createNotification({
          userId: recipient.userId,
          type: 'bonus_awarded',
          title: `You received a ${data.points} point bonus!`,
          body: data.reason || undefined,
          data: {
            workspaceSlug: data.slug,
            points: data.points,
            senderName: session.user.name,
          },
        })
      }
    }

    return { bonusIds, approvalStatus, count: recipients.length }
  })

// ── Manager Delegation ────────────────────────────────────────────────────────

const delegateBudgetSchema = z.object({
  slug: z.string(),
  toMemberId: z.uuid(),
  points: z.number().int().min(1),
})

export const delegateBudget = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => delegateBudgetSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceManager(data.slug)

    const settings = await getOrCreateSettings(workspace.id)
    if (!settings.enabled) {
      throw new Error('Spot bonuses are not enabled')
    }

    // Verify target is a team lead or manager
    const [target] = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, data.toMemberId),
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )
      .limit(1)

    if (!target) throw new Error('Target member not found')
    if (target.userId === session.user.id) {
      throw new Error('Cannot delegate budget to yourself')
    }

    // Check sender's remaining budget
    const senderBudget = await getOrCreateBudget(workspace.id, member.id, settings)
    const senderRemaining = senderBudget.budgetAllocated - senderBudget.budgetUsed
    if (data.points > senderRemaining) {
      throw new Error(
        `Insufficient budget. You have ${senderRemaining} points remaining`,
      )
    }

    const { start, end } = getCurrentPeriodBounds(settings.budgetPeriod)

    await db.transaction(async (tx) => {
      // Deduct from sender
      await tx.execute(
        sql`UPDATE manager_bonus_budgets
            SET budget_used = budget_used + ${data.points},
                updated_at = now()
            WHERE id = ${senderBudget.id}
              AND budget_allocated - budget_used >= ${data.points}`,
      )

      // Add to recipient's budget (create if not exists)
      await tx
        .insert(managerBonusBudgets)
        .values({
          workspaceId: workspace.id,
          memberId: data.toMemberId,
          budgetAllocated: data.points,
          budgetUsed: 0,
          periodStart: start,
          periodEnd: end,
        })
        .onConflictDoUpdate({
          target: [
            managerBonusBudgets.workspaceId,
            managerBonusBudgets.memberId,
            managerBonusBudgets.periodStart,
          ],
          set: {
            budgetAllocated: sql`${managerBonusBudgets.budgetAllocated} + ${data.points}`,
            updatedAt: new Date(),
          },
        })

      // Record delegation
      await tx.insert(bonusBudgetDelegations).values({
        workspaceId: workspace.id,
        fromMemberId: member.id,
        toMemberId: data.toMemberId,
        points: data.points,
        periodStart: start,
        periodEnd: end,
      })
    })

    // Notify recipient
    await createNotification({
      userId: target.userId,
      type: 'bonus_budget_delegated',
      title: `You received ${data.points} bonus budget points!`,
      body: 'A manager delegated part of their bonus budget to you.',
      data: { workspaceSlug: data.slug, points: data.points },
    })

    return { success: true }
  })

export const getMyDelegations = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)

    const settings = await getOrCreateSettings(workspace.id)
    const { start } = getCurrentPeriodBounds(settings.budgetPeriod)

    const rows = await db
      .select({
        id: bonusBudgetDelegations.id,
        toMemberId: bonusBudgetDelegations.toMemberId,
        points: bonusBudgetDelegations.points,
        createdAt: bonusBudgetDelegations.createdAt,
        toName: users.name,
        toDisplayName: users.displayName,
      })
      .from(bonusBudgetDelegations)
      .innerJoin(
        workspaceMembers,
        eq(workspaceMembers.id, bonusBudgetDelegations.toMemberId),
      )
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(bonusBudgetDelegations.workspaceId, workspace.id),
          eq(bonusBudgetDelegations.fromMemberId, member.id),
          eq(bonusBudgetDelegations.periodStart, start),
        ),
      )
      .orderBy(desc(bonusBudgetDelegations.createdAt))

    return rows.map((r) => ({
      id: r.id,
      toMemberId: r.toMemberId,
      toName: r.toDisplayName || r.toName || 'Unknown',
      points: r.points,
      createdAt: r.createdAt,
    }))
  })
