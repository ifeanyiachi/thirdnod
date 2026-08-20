import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc } from 'drizzle-orm'
import { pointsBalanceTypeSchema, recognitionModeSchema, voteCostModeSchema, pointsRequirementSchema, slugInput } from '@/lib/schemas'
import { db } from './db'
import {
  workspaces,
  workspaceMembers,
  pointsTransactions,
} from './db/schema'
import { requireWorkspaceMember, requirePermission } from './workspace-auth'
import { awardPoints } from './services/points'

export { awardPoints }

// ── Get my points ─────────────────────────────────────────────────────────

export const getMyPoints = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [row] = await db
      .select({
        allowanceRemaining: workspaceMembers.pointsAllowanceRemaining,
        redeemableBalance: workspaceMembers.pointsRedeemableBalance,
        allowancePeriodStart: workspaceMembers.pointsAllowancePeriodStart,
        earnedLifetime: workspaceMembers.pointsEarnedLifetime,
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, member.id))
      .limit(1)

    return {
      allowanceRemaining: row?.allowanceRemaining ?? 0,
      redeemableBalance: row?.redeemableBalance ?? 0,
      allowancePeriodStart: row?.allowancePeriodStart ?? null,
      earnedLifetime: row?.earnedLifetime ?? 0,
      pointValue: workspace.pointValue ? Number(workspace.pointValue) : null,
      monthlyAllowance: workspace.monthlyPointsAllowance ?? 0,
      recognitionMode: workspace.recognitionMode,
      peerRecognitionPointsRequirement: workspace.peerRecognitionPointsRequirement ?? 'optional',
    }
  })

// ── Points ledger ─────────────────────────────────────────────────────────

const ledgerSchema = z.object({
  slug: z.string(),
  memberId: z.uuid().optional(),
  balanceType: pointsBalanceTypeSchema.optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
})

export const getPointsLedger = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => ledgerSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)
    const targetMemberId = data.memberId ?? member.id

    if (targetMemberId !== member.id && member.role !== 'workspace_admin') {
      throw new Error('Cannot view another member\'s points ledger')
    }

    const conditions = [
      eq(pointsTransactions.workspaceId, workspace.id),
      eq(pointsTransactions.memberId, targetMemberId),
    ]
    if (data.balanceType) {
      conditions.push(eq(pointsTransactions.balanceType, data.balanceType))
    }

    const limit = data.limit ?? 50
    const offset = data.offset ?? 0

    const rows = await db
      .select()
      .from(pointsTransactions)
      .where(and(...conditions))
      .orderBy(desc(pointsTransactions.createdAt))
      .limit(limit + 1)
      .offset(offset)

    const hasMore = rows.length > limit
    return {
      transactions: rows.slice(0, limit),
      hasMore,
      nextOffset: hasMore ? offset + limit : null,
    }
  })

// ── Admin: set points policy ──────────────────────────────────────────────

const policySchema = z.object({
  slug: z.string(),
  recognitionMode: recognitionModeSchema.optional(),
  pointValue: z.number().min(0).max(100000).optional(),
  monthlyPointsAllowance: z.number().int().min(0).max(100000).optional(),
  voteCostMode: voteCostModeSchema.optional(),
  maxVotesPerRecognition: z.number().int().min(1).max(1000).nullable().optional(),
  pointsExpireMonths: z.number().int().min(1).max(120).nullable().optional(),
  peerRecognitionPointsRequirement: pointsRequirementSchema.optional(),
})

export const setPointsPolicy = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => policySchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'workspace.update')

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.recognitionMode !== undefined) updates.recognitionMode = data.recognitionMode
    if (data.pointValue !== undefined) updates.pointValue = String(data.pointValue)
    if (data.monthlyPointsAllowance !== undefined) updates.monthlyPointsAllowance = data.monthlyPointsAllowance
    if (data.voteCostMode !== undefined) updates.voteCostMode = data.voteCostMode
    if (data.maxVotesPerRecognition !== undefined) updates.maxVotesPerRecognition = data.maxVotesPerRecognition
    if (data.pointsExpireMonths !== undefined) updates.pointsExpireMonths = data.pointsExpireMonths
    if (data.peerRecognitionPointsRequirement !== undefined) updates.peerRecognitionPointsRequirement = data.peerRecognitionPointsRequirement

    await db.update(workspaces).set(updates).where(eq(workspaces.id, workspace.id))

    return { success: true }
  })

// ── Admin: adjust points ──────────────────────────────────────────────────

const adjustSchema = z.object({
  slug: z.string(),
  memberId: z.uuid(),
  balanceType: pointsBalanceTypeSchema,
  points: z.number().int().min(-100000).max(100000),
  reason: z.string().min(1).max(500),
})

export const adjustPoints = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => adjustSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'workspace.update')

    if (data.points === 0) throw new Error('Points adjustment cannot be zero')

    const [target] = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(and(
        eq(workspaceMembers.id, data.memberId),
        eq(workspaceMembers.workspaceId, workspace.id),
      ))
    if (!target) throw new Error('Member not found')

    const result = await awardPoints({
      workspaceId: workspace.id,
      memberId: data.memberId,
      balanceType: data.balanceType,
      type: 'adjustment',
      points: data.points,
    })

    return { newBalance: result.newBalance }
  })
