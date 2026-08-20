import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, gte, lte, isNull, sql, count, max, desc } from 'drizzle-orm'
import { slugInput } from '@/lib/schemas'
import { db } from './db'
import {
  nods,
  nodRecipients,
  nodReactions,
  nodResponses,
  nodValueTags,
  orgTeams,
  orgTeamMembers,
  recognitionVotes,
  users,
  workspaceMembers,
  workspaceValues,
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

// ── Org team members detail (for team leads) ────────────────────────────

export const getOrgTeamMembersDetail = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => orgTeamStatsInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)
    const workspaceId = workspace.id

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
        role: orgTeamMembers.role,
        userName: users.name,
        userEmail: users.email,
        userImage: users.image,
        department: workspaceMembers.department,
        jobTitle: workspaceMembers.jobTitle,
      })
      .from(orgTeamMembers)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, orgTeamMembers.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(orgTeamMembers.teamId, data.teamId))
      .orderBy(users.name)

    if (members.length === 0) return { teamName: team.name, members: [] }

    const memberUserIds = members.map((m) => m.userId)

    const lastRecognized = await db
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
      .groupBy(nodRecipients.claimedByUserId)

    const lastRecMap = new Map(
      lastRecognized.map((r) => [r.claimedByUserId, r.lastRecognizedAt]),
    )

    return {
      teamName: team.name,
      members: members.map((m) => ({
        ...m,
        lastRecognizedAt: lastRecMap.get(m.userId) ?? null,
      })),
    }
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

// ── Team engagement scoring ───────────────────────────────────────────

export const getTeamEngagement = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)
    const workspaceId = workspace.id

    const now = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)

    const reports = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        pointsEarnedLifetime: workspaceMembers.pointsEarnedLifetime,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.managerMemberId, member.id),
        ),
      )

    if (reports.length === 0) return []

    const reportUserIds = reports.map((r) => r.userId)
    const userIdFilter = sql`IN (${sql.join(reportUserIds.map((id) => sql`${id}`), sql`, `)})`

    const [sentThisMonth, sentLastMonth, reactionsGiven, commentsGiven, boostRows, valuesDiversity] = await Promise.all([
      db
        .select({ senderId: nods.senderId, cnt: count() })
        .from(nods)
        .where(and(
          eq(nods.workspaceId, workspaceId), eq(nods.status, 'published'), isNull(nods.deletedAt),
          gte(nods.publishedAt, monthStart), sql`${nods.senderId} ${userIdFilter}`,
        ))
        .groupBy(nods.senderId),
      db
        .select({ senderId: nods.senderId, cnt: count() })
        .from(nods)
        .where(and(
          eq(nods.workspaceId, workspaceId), eq(nods.status, 'published'), isNull(nods.deletedAt),
          gte(nods.publishedAt, lastMonthStart), lte(nods.publishedAt, lastMonthEnd),
          sql`${nods.senderId} ${userIdFilter}`,
        ))
        .groupBy(nods.senderId),
      db
        .select({ userId: nodReactions.userId, cnt: count() })
        .from(nodReactions)
        .where(and(gte(nodReactions.createdAt, monthStart), sql`${nodReactions.userId} ${userIdFilter}`))
        .groupBy(nodReactions.userId),
      db
        .select({ userId: nodResponses.userId, cnt: count() })
        .from(nodResponses)
        .where(and(gte(nodResponses.createdAt, monthStart), sql`${nodResponses.userId} ${userIdFilter}`))
        .groupBy(nodResponses.userId),
      db
        .select({
          odm: sql<string>`wm."userId"`.as('voter_user_id'),
          cnt: count(),
        })
        .from(recognitionVotes)
        .innerJoin(sql`${workspaceMembers} AS wm`, sql`wm.id = ${recognitionVotes.voterMemberId}`)
        .where(and(gte(recognitionVotes.createdAt, monthStart), sql`wm."userId" ${userIdFilter}`))
        .groupBy(sql`wm."userId"`),
      db
        .select({
          senderId: nods.senderId,
          distinctValues: sql<number>`COUNT(DISTINCT ${nodValueTags.workspaceValueId})`.as('distinct_values'),
        })
        .from(nodValueTags)
        .innerJoin(nods, eq(nods.id, nodValueTags.nodId))
        .where(and(
          eq(nods.workspaceId, workspaceId), eq(nods.status, 'published'), isNull(nods.deletedAt),
          gte(nods.publishedAt, monthStart), sql`${nods.senderId} ${userIdFilter}`,
        ))
        .groupBy(nods.senderId),
    ])

    const sentThisMonthMap = new Map(sentThisMonth.map((r) => [r.senderId, r.cnt]))
    const sentLastMonthMap = new Map(sentLastMonth.map((r) => [r.senderId, r.cnt]))
    const reactionsMap = new Map(reactionsGiven.map((r) => [r.userId, r.cnt]))
    const commentsMap = new Map(commentsGiven.map((r) => [r.userId, r.cnt]))
    const boostMap = new Map(boostRows.map((r) => [r.odm, r.cnt]))
    const valuesDiversityMap = new Map(valuesDiversity.map((r) => [r.senderId, r.distinctValues]))

    // Streak: consecutive weeks with ≥1 nod sent
    const twelveWeeksAgo = new Date(now)
    twelveWeeksAgo.setDate(twelveWeeksAgo.getDate() - 84)

    const weeklyNods = await db
      .select({
        senderId: nods.senderId,
        weekNum: sql<number>`EXTRACT(WEEK FROM ${nods.publishedAt})`.as('week_num'),
        yearNum: sql<number>`EXTRACT(YEAR FROM ${nods.publishedAt})`.as('year_num'),
      })
      .from(nods)
      .where(and(
        eq(nods.workspaceId, workspaceId), eq(nods.status, 'published'), isNull(nods.deletedAt),
        gte(nods.publishedAt, twelveWeeksAgo), sql`${nods.senderId} ${userIdFilter}`,
      ))
      .groupBy(nods.senderId, sql`EXTRACT(WEEK FROM ${nods.publishedAt})`, sql`EXTRACT(YEAR FROM ${nods.publishedAt})`)

    const userWeeks = new Map<string, Set<string>>()
    for (const r of weeklyNods) {
      if (!r.senderId) continue
      if (!userWeeks.has(r.senderId)) userWeeks.set(r.senderId, new Set())
      userWeeks.get(r.senderId)!.add(`${r.yearNum}-${r.weekNum}`)
    }

    function computeStreak(userId: string): number {
      const weeks = userWeeks.get(userId)
      if (!weeks) return 0
      let streak = 0
      const d = new Date(now)
      for (let i = 0; i < 12; i++) {
        const w = getISOWeek(d)
        const y = d.getFullYear()
        if (weeks.has(`${y}-${w}`)) {
          streak++
        } else {
          break
        }
        d.setDate(d.getDate() - 7)
      }
      return streak
    }

    // Top 3 values given and received per user
    const [valuesGiven, valuesReceived, lastRecognized, totalWorkspaceValues] = await Promise.all([
      db
        .select({
          senderId: nods.senderId,
          valueName: workspaceValues.name,
          valueEmoji: workspaceValues.emoji,
          cnt: count(),
        })
        .from(nodValueTags)
        .innerJoin(nods, eq(nods.id, nodValueTags.nodId))
        .innerJoin(workspaceValues, eq(workspaceValues.id, nodValueTags.workspaceValueId))
        .where(and(
          eq(nods.workspaceId, workspaceId), eq(nods.status, 'published'), isNull(nods.deletedAt),
          sql`${nods.senderId} ${userIdFilter}`,
        ))
        .groupBy(nods.senderId, nodValueTags.workspaceValueId, workspaceValues.name, workspaceValues.emoji)
        .orderBy(nods.senderId, desc(count())),
      db
        .select({
          recipientUserId: nodRecipients.claimedByUserId,
          valueName: workspaceValues.name,
          valueEmoji: workspaceValues.emoji,
          cnt: count(),
        })
        .from(nodValueTags)
        .innerJoin(nods, eq(nods.id, nodValueTags.nodId))
        .innerJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
        .innerJoin(workspaceValues, eq(workspaceValues.id, nodValueTags.workspaceValueId))
        .where(and(
          eq(nods.workspaceId, workspaceId), eq(nods.status, 'published'), isNull(nods.deletedAt),
          sql`${nodRecipients.claimedByUserId} ${userIdFilter}`,
        ))
        .groupBy(nodRecipients.claimedByUserId, nodValueTags.workspaceValueId, workspaceValues.name, workspaceValues.emoji)
        .orderBy(nodRecipients.claimedByUserId, desc(count())),
      db
        .select({
          claimedByUserId: nodRecipients.claimedByUserId,
          lastRecognizedAt: max(nods.publishedAt),
        })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(and(
          eq(nods.workspaceId, workspaceId), eq(nods.status, 'published'), isNull(nods.deletedAt),
          sql`${nodRecipients.claimedByUserId} ${userIdFilter}`,
        ))
        .groupBy(nodRecipients.claimedByUserId),
      db
        .select({ cnt: count() })
        .from(workspaceValues)
        .where(and(eq(workspaceValues.workspaceId, workspaceId), eq(workspaceValues.isActive, true))),
    ])

    const lastRecMap = new Map(lastRecognized.map((r) => [r.claimedByUserId, r.lastRecognizedAt]))
    const totalValuesCount = totalWorkspaceValues[0]?.cnt ?? 1

    const topValuesGivenMap = new Map<string, Array<{ name: string; emoji: string | null; count: number }>>()
    for (const r of valuesGiven) {
      if (!r.senderId) continue
      const arr = topValuesGivenMap.get(r.senderId) ?? []
      if (arr.length < 3) arr.push({ name: r.valueName, emoji: r.valueEmoji, count: r.cnt })
      topValuesGivenMap.set(r.senderId, arr)
    }

    const topValuesReceivedMap = new Map<string, Array<{ name: string; emoji: string | null; count: number }>>()
    for (const r of valuesReceived) {
      if (!r.recipientUserId) continue
      const arr = topValuesReceivedMap.get(r.recipientUserId) ?? []
      if (arr.length < 3) arr.push({ name: r.valueName, emoji: r.valueEmoji, count: r.cnt })
      topValuesReceivedMap.set(r.recipientUserId, arr)
    }

    return reports.map((r) => {
      const nodsSent = sentThisMonthMap.get(r.userId) ?? 0
      const nodsLastMonth = sentLastMonthMap.get(r.userId) ?? 0
      const reactions = reactionsMap.get(r.userId) ?? 0
      const comments = commentsMap.get(r.userId) ?? 0
      const boosts = boostMap.get(r.userId) ?? 0
      const valDiversity = valuesDiversityMap.get(r.userId) ?? 0
      const streak = computeStreak(r.userId)

      const nodScore = Math.min(nodsSent * 20, 100)
      const interactionScore = Math.min((reactions + comments) * 10, 100)
      const streakScore = Math.min(streak * 25, 100)
      const diversityScore = totalValuesCount > 0 ? Math.min((valDiversity / totalValuesCount) * 100, 100) : 0
      const boostScore = Math.min(boosts * 25, 100)

      const engagementScore = Math.round(
        nodScore * 0.30 + interactionScore * 0.20 + streakScore * 0.20 + diversityScore * 0.15 + boostScore * 0.15,
      )

      const lastMonthNodScore = Math.min(nodsLastMonth * 20, 100)
      const trend: 'up' | 'down' | 'flat' =
        engagementScore > lastMonthNodScore * 0.30 + 35 ? 'up'
          : engagementScore < lastMonthNodScore * 0.30 - 5 ? 'down' : 'flat'

      const lastRecAt = lastRecMap.get(r.userId) ?? null
      const daysSinceRecognized = lastRecAt
        ? Math.floor((now.getTime() - new Date(lastRecAt).getTime()) / (1000 * 60 * 60 * 24))
        : null

      return {
        userId: r.userId,
        memberId: r.id,
        engagementScore,
        trend,
        streak,
        topValuesGiven: topValuesGivenMap.get(r.userId) ?? [],
        topValuesReceived: topValuesReceivedMap.get(r.userId) ?? [],
        daysSinceRecognized,
        pointsEarnedLifetime: r.pointsEarnedLifetime ?? 0,
      }
    })
  })

// ── 1:1 Prep data for a specific team member ──────────────────────────

const oneOnOnePrepInput = z.object({
  slug: z.string().min(1),
  userId: z.string().min(1),
})

export const getOneOnOnePrep = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => oneOnOnePrepInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)
    const workspaceId = workspace.id

    const [recentSent, recentReceived] = await Promise.all([
      db
        .select({
          id: nods.id,
          messageBody: nods.messageBody,
          publishedAt: nods.publishedAt,
          recipientName: nodRecipients.recipientName,
        })
        .from(nods)
        .innerJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
        .where(and(
          eq(nods.workspaceId, workspaceId), eq(nods.senderId, data.userId),
          eq(nods.status, 'published'), isNull(nods.deletedAt),
        ))
        .orderBy(desc(nods.publishedAt))
        .limit(5),
      db
        .select({
          id: nods.id,
          messageBody: nods.messageBody,
          publishedAt: nods.publishedAt,
          senderName: users.name,
        })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .innerJoin(users, eq(users.id, nods.senderId))
        .where(and(
          eq(nods.workspaceId, workspaceId), eq(nodRecipients.claimedByUserId, data.userId),
          eq(nods.status, 'published'), isNull(nods.deletedAt),
        ))
        .orderBy(desc(nods.publishedAt))
        .limit(5),
    ])

    return { recentSent, recentReceived }
  })

function getISOWeek(date: Date): number {
  const d = new Date(date.getTime())
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7))
  const week1 = new Date(d.getFullYear(), 0, 4)
  return 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7)
}
