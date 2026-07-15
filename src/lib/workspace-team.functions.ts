import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, gte, isNull, sql, count, max } from 'drizzle-orm'
import { slugInput } from '@/lib/schemas'
import { db } from './db'
import {
  nods,
  nodRecipients,
  orgTeams,
  orgTeamMembers,
  users,
  workspaceMembers,
} from './db/schema'
import { requireWorkspaceManager } from './workspace-auth'

// ── Get my direct reports ────────────────────────────────────────────────

export const getMyTeam = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)
    const workspaceId = workspace.id
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)

    const reports = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        department: workspaceMembers.department,
        jobTitle: workspaceMembers.jobTitle,
        pointsAllowanceRemaining: workspaceMembers.pointsAllowanceRemaining,
        pointsRedeemableBalance: workspaceMembers.pointsRedeemableBalance,
        userName: users.name,
        userEmail: users.email,
        userImage: users.image,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.managerMemberId, member.id),
        ),
      )

    if (reports.length === 0) return []

    const reportUserIds = reports.map((r) => r.userId)

    const [sentCounts, receivedData] = await Promise.all([
      db
        .select({
          senderId: nods.senderId,
          nodCount: count(),
        })
        .from(nods)
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            gte(nods.publishedAt, monthStart),
            sql`${nods.senderId} IN (${sql.join(reportUserIds.map((id) => sql`${id}`), sql`, `)})`,
          ),
        )
        .groupBy(nods.senderId),

      db
        .select({
          claimedByUserId: nodRecipients.claimedByUserId,
          nodCount: count(),
          lastRecognizedAt: max(nods.publishedAt),
        })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            sql`${nodRecipients.claimedByUserId} IN (${sql.join(reportUserIds.map((id) => sql`${id}`), sql`, `)})`,
          ),
        )
        .groupBy(nodRecipients.claimedByUserId),
    ])

    const sentMap = new Map(sentCounts.map((s) => [s.senderId, s.nodCount]))

    const receivedThisMonthMap = new Map<string, number>()
    const lastRecognizedMap = new Map<string, Date | null>()
    for (const r of receivedData) {
      if (!r.claimedByUserId) continue
      lastRecognizedMap.set(r.claimedByUserId, r.lastRecognizedAt)
    }

    const receivedThisMonth = await db
      .select({
        claimedByUserId: nodRecipients.claimedByUserId,
        nodCount: count(),
      })
      .from(nodRecipients)
      .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
      .where(
        and(
          eq(nods.workspaceId, workspaceId),
          eq(nods.status, 'published'),
          isNull(nods.deletedAt),
          gte(nods.publishedAt, monthStart),
          sql`${nodRecipients.claimedByUserId} IN (${sql.join(reportUserIds.map((id) => sql`${id}`), sql`, `)})`,
        ),
      )
      .groupBy(nodRecipients.claimedByUserId)

    for (const r of receivedThisMonth) {
      if (r.claimedByUserId) receivedThisMonthMap.set(r.claimedByUserId, r.nodCount)
    }

    return reports.map((r) => ({
      id: r.id,
      userId: r.userId,
      userName: r.userName,
      userEmail: r.userEmail,
      userImage: r.userImage,
      role: r.role,
      department: r.department,
      jobTitle: r.jobTitle,
      nodsSentThisMonth: sentMap.get(r.userId) ?? 0,
      nodsReceivedThisMonth: receivedThisMonthMap.get(r.userId) ?? 0,
      lastRecognizedAt: lastRecognizedMap.get(r.userId) ?? null,
      pointsAllowanceRemaining: r.pointsAllowanceRemaining ?? 0,
      pointsRedeemableBalance: r.pointsRedeemableBalance ?? 0,
    }))
  })

// ── Get team stats ───────────────────────────────────────────────────────

export const getTeamStats = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)
    const workspaceId = workspace.id
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)
    const gapThreshold = new Date()
    gapThreshold.setDate(gapThreshold.getDate() - 14)

    const reports = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        pointsAllowanceRemaining: workspaceMembers.pointsAllowanceRemaining,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.managerMemberId, member.id),
        ),
      )

    const totalReports = reports.length
    if (totalReports === 0) {
      return {
        totalReports: 0,
        teamNodsSentThisMonth: 0,
        teamNodsReceivedThisMonth: 0,
        allowanceUsedPercent: 0,
        recognitionGaps: 0,
      }
    }

    const reportUserIds = reports.map((r) => r.userId)
    const monthlyAllowance = workspace.monthlyPointsAllowance ?? 0

    const [[sentRow], [receivedRow], gapRows] = await Promise.all([
      db
        .select({ total: count() })
        .from(nods)
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            gte(nods.publishedAt, monthStart),
            sql`${nods.senderId} IN (${sql.join(reportUserIds.map((id) => sql`${id}`), sql`, `)})`,
          ),
        ),

      db
        .select({ total: count() })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            gte(nods.publishedAt, monthStart),
            sql`${nodRecipients.claimedByUserId} IN (${sql.join(reportUserIds.map((id) => sql`${id}`), sql`, `)})`,
          ),
        ),

      db
        .select({
          claimedByUserId: nodRecipients.claimedByUserId,
          lastRecognizedAt: max(nods.publishedAt),
        })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            sql`${nodRecipients.claimedByUserId} IN (${sql.join(reportUserIds.map((id) => sql`${id}`), sql`, `)})`,
          ),
        )
        .groupBy(nodRecipients.claimedByUserId),
    ])

    const recognizedUserIds = new Set(gapRows.map((r) => r.claimedByUserId).filter(Boolean))
    let gaps = 0
    for (const uid of reportUserIds) {
      if (!recognizedUserIds.has(uid)) {
        gaps++
        continue
      }
      const row = gapRows.find((r) => r.claimedByUserId === uid)
      if (row?.lastRecognizedAt && row.lastRecognizedAt < gapThreshold) {
        gaps++
      }
    }

    const totalAllowance = totalReports * monthlyAllowance
    const totalUsed = reports.reduce(
      (sum, r) => sum + (monthlyAllowance - (r.pointsAllowanceRemaining ?? 0)),
      0,
    )
    const allowanceUsedPercent = totalAllowance > 0
      ? Math.round((totalUsed / totalAllowance) * 100)
      : 0

    return {
      totalReports,
      teamNodsSentThisMonth: sentRow?.total ?? 0,
      teamNodsReceivedThisMonth: receivedRow?.total ?? 0,
      allowanceUsedPercent,
      recognitionGaps: gaps,
    }
  })

// ── Org team stats (formal teams, not manager reports) ──────────────────

const orgTeamStatsInput = z.object({
  slug: z.string().min(1),
  teamId: z.uuid(),
})

export const getOrgTeamStats = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => orgTeamStatsInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)
    const workspaceId = workspace.id
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)

    const [team] = await db
      .select({ id: orgTeams.id, name: orgTeams.name })
      .from(orgTeams)
      .where(
        and(
          eq(orgTeams.id, data.teamId),
          eq(orgTeams.workspaceId, workspaceId),
        ),
      )
      .limit(1)

    if (!team) throw new Error('Team not found')

    const members = await db
      .select({
        memberId: orgTeamMembers.memberId,
        userId: workspaceMembers.userId,
      })
      .from(orgTeamMembers)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, orgTeamMembers.memberId))
      .where(eq(orgTeamMembers.teamId, data.teamId))

    const totalMembers = members.length
    if (totalMembers === 0) {
      return {
        teamName: team.name,
        totalMembers: 0,
        nodsSentThisMonth: 0,
        nodsReceivedThisMonth: 0,
        recognitionGaps: 0,
      }
    }

    const memberUserIds = members.map((m) => m.userId)

    const [[sentRow], [receivedRow], gapRows] = await Promise.all([
      db
        .select({ total: count() })
        .from(nods)
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            gte(nods.publishedAt, monthStart),
            sql`${nods.senderId} IN (${sql.join(memberUserIds.map((id) => sql`${id}`), sql`, `)})`,
          ),
        ),

      db
        .select({ total: count() })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            gte(nods.publishedAt, monthStart),
            sql`${nodRecipients.claimedByUserId} IN (${sql.join(memberUserIds.map((id) => sql`${id}`), sql`, `)})`,
          ),
        ),

      db
        .select({
          claimedByUserId: nodRecipients.claimedByUserId,
          lastRecognizedAt: max(nods.publishedAt),
        })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            sql`${nodRecipients.claimedByUserId} IN (${sql.join(memberUserIds.map((id) => sql`${id}`), sql`, `)})`,
          ),
        )
        .groupBy(nodRecipients.claimedByUserId),
    ])

    const gapThreshold = new Date()
    gapThreshold.setDate(gapThreshold.getDate() - 14)
    const recognizedUserIds = new Set(gapRows.map((r) => r.claimedByUserId).filter(Boolean))
    let gaps = 0
    for (const uid of memberUserIds) {
      if (!recognizedUserIds.has(uid)) {
        gaps++
        continue
      }
      const row = gapRows.find((r) => r.claimedByUserId === uid)
      if (row?.lastRecognizedAt && row.lastRecognizedAt < gapThreshold) {
        gaps++
      }
    }

    return {
      teamName: team.name,
      totalMembers,
      nodsSentThisMonth: sentRow?.total ?? 0,
      nodsReceivedThisMonth: receivedRow?.total ?? 0,
      recognitionGaps: gaps,
    }
  })
