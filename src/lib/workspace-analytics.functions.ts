import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, gte, sql, count, isNull, desc, asc } from 'drizzle-orm'
import { slugInput } from '@/lib/schemas'
import { db } from './db'
import { publishedNodConditions as basePublishedConditions } from './db/query-helpers'
import {
  nods,
  nodRecipients,
  nodValueTags,
  workspaceValues,
  workspaceMembers,
  pointsTransactions,
  users,
} from './db/schema'
import { requireWorkspaceManager } from './workspace-auth'

const dateRangeSchema = z.object({
  slug: z.string(),
  dateRange: z.enum(['month', 'quarter', 'year', 'all']).optional(),
})

function getDateCutoff(range: string | undefined): Date | null {
  if (!range || range === 'all') return null
  const now = new Date()
  switch (range) {
    case 'month':
      return new Date(now.getFullYear(), now.getMonth(), 1)
    case 'quarter':
      return new Date(now.getFullYear(), now.getMonth() - 3, now.getDate())
    case 'year':
      return new Date(now.getFullYear() - 1, now.getMonth(), now.getDate())
    default:
      return null
  }
}

function publishedNodConditions(workspaceId: string, cutoff: Date | null) {
  const conditions = [
    eq(nods.workspaceId, workspaceId),
    ...basePublishedConditions(),
  ]
  if (cutoff) {
    conditions.push(gte(nods.publishedAt, cutoff))
  }
  return conditions
}

// ── Overview ──────────────────────────────────────────────────────────────

export const getAnalyticsOverview = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)
    const cutoff = getDateCutoff(data.dateRange)
    const conditions = publishedNodConditions(workspace.id, cutoff)

    const [
      [totalResult],
      [giversResult],
      [memberCountResult],
      weeklyTrend,
    ] = await Promise.all([
      db
        .select({ value: count() })
        .from(nods)
        .where(and(...conditions)),
      db
        .select({ value: sql<number>`count(distinct ${nods.senderId})` })
        .from(nods)
        .where(and(...conditions)),
      db
        .select({ value: count() })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.status, 'active'),
          ),
        ),
      db
        .select({
          week: sql<string>`to_char(date_trunc('week', ${nods.publishedAt}), 'YYYY-MM-DD')`.as('week'),
          count: sql<number>`count(*)`.as('nod_count'),
        })
        .from(nods)
        .where(
          and(
            eq(nods.workspaceId, workspace.id),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            gte(nods.publishedAt, sql`now() - interval '8 weeks'`),
          ),
        )
        .groupBy(sql`date_trunc('week', ${nods.publishedAt})`)
        .orderBy(asc(sql`date_trunc('week', ${nods.publishedAt})`)),
    ])

    const totalNods = totalResult?.value ?? 0
    const activeGivers = Number(giversResult?.value ?? 0)
    const totalMembers = memberCountResult?.value ?? 1
    const participationRate = totalMembers > 0
      ? Math.round((activeGivers / totalMembers) * 100)
      : 0
    const avgPerMember = totalMembers > 0
      ? Math.round((Number(totalNods) / totalMembers) * 10) / 10
      : 0

    return {
      participationRate,
      totalNods: Number(totalNods),
      avgPerMember,
      activeGivers,
      weeklyTrend: weeklyTrend.map((r) => ({
        week: r.week,
        count: Number(r.count),
      })),
    }
  })

// ── Value Breakdown ───────────────────────────────────────────────────────

export const getValueBreakdown = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)
    const cutoff = getDateCutoff(data.dateRange)

    const conditions = [
      eq(nods.workspaceId, workspace.id),
      eq(nods.status, 'published'),
      isNull(nods.deletedAt),
    ]
    if (cutoff) {
      conditions.push(gte(nods.publishedAt, cutoff))
    }

    const rows = await db
      .select({
        id: workspaceValues.id,
        name: workspaceValues.name,
        emoji: workspaceValues.emoji,
        color: workspaceValues.color,
        count: sql<number>`count(*)`.as('tag_count'),
      })
      .from(nodValueTags)
      .innerJoin(workspaceValues, eq(workspaceValues.id, nodValueTags.workspaceValueId))
      .innerJoin(nods, eq(nods.id, nodValueTags.nodId))
      .where(and(...conditions))
      .groupBy(workspaceValues.id, workspaceValues.name, workspaceValues.emoji, workspaceValues.color)
      .orderBy(desc(sql`count(*)`))

    return {
      values: rows.map((r) => ({
        id: r.id,
        name: r.name,
        emoji: r.emoji,
        color: r.color,
        count: Number(r.count),
      })),
    }
  })

// ── People Insights ───────────────────────────────────────────────────────

export const getPeopleInsights = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)
    const cutoff = getDateCutoff(data.dateRange)

    const nodConditions = [
      eq(nods.workspaceId, workspace.id),
      eq(nods.status, 'published'),
      isNull(nods.deletedAt),
    ]
    if (cutoff) {
      nodConditions.push(gte(nods.publishedAt, cutoff))
    }

    const [topGivers, topRecognized, [gapSendResult], [gapRecvResult]] = await Promise.all([
      db
        .select({
          userId: nods.senderId,
          userName: users.displayName,
          userNameFallback: users.name,
          userImage: users.image,
          count: sql<number>`count(*)`.as('sent_count'),
        })
        .from(nods)
        .innerJoin(users, eq(users.id, nods.senderId))
        .where(and(...nodConditions))
        .groupBy(nods.senderId, users.displayName, users.name, users.image)
        .orderBy(desc(sql`count(*)`))
        .limit(5),

      db
        .select({
          userId: nodRecipients.claimedByUserId,
          userName: users.displayName,
          userNameFallback: users.name,
          userImage: users.image,
          count: sql<number>`count(*)`.as('recv_count'),
        })
        .from(nodRecipients)
        .innerJoin(nods, and(eq(nods.id, nodRecipients.nodId), ...nodConditions))
        .innerJoin(users, eq(users.id, nodRecipients.claimedByUserId))
        .groupBy(nodRecipients.claimedByUserId, users.displayName, users.name, users.image)
        .orderBy(desc(sql`count(*)`))
        .limit(5),

      db
        .select({
          value: sql<number>`count(*)`.as('gap_count'),
        })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.status, 'active'),
            sql`${workspaceMembers.userId} NOT IN (
              SELECT ${nods.senderId} FROM ${nods}
              WHERE ${nods.workspaceId} = ${workspace.id}
                AND ${nods.status} = 'published'
                AND ${nods.deletedAt} IS NULL
                ${cutoff ? sql`AND ${nods.publishedAt} >= ${cutoff}` : sql``}
            )`,
          ),
        ),

      db
        .select({
          value: sql<number>`count(*)`.as('gap_count'),
        })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.status, 'active'),
            sql`${workspaceMembers.userId} NOT IN (
              SELECT ${nodRecipients.claimedByUserId} FROM ${nodRecipients}
              INNER JOIN ${nods} ON ${nods.id} = ${nodRecipients.nodId}
              WHERE ${nods.workspaceId} = ${workspace.id}
                AND ${nods.status} = 'published'
                AND ${nods.deletedAt} IS NULL
                AND ${nodRecipients.claimedByUserId} IS NOT NULL
                ${cutoff ? sql`AND ${nods.publishedAt} >= ${cutoff}` : sql``}
            )`,
          ),
        ),
    ])

    return {
      topGivers: topGivers.map((r) => ({
        userId: r.userId,
        name: r.userName || r.userNameFallback || null,
        image: r.userImage,
        count: Number(r.count),
      })),
      topRecognized: topRecognized
        .filter((r) => r.userId != null)
        .map((r) => ({
          userId: r.userId!,
          name: r.userName || r.userNameFallback || null,
          image: r.userImage,
          count: Number(r.count),
        })),
      gapsSending: Number(gapSendResult?.value ?? 0),
      gapsReceiving: Number(gapRecvResult?.value ?? 0),
    }
  })

// ── Points Analytics ──────────────────────────────────────────────────────

export const getPointsAnalytics = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)
    const cutoff = getDateCutoff(data.dateRange)

    const txConditions = [eq(pointsTransactions.workspaceId, workspace.id)]
    if (cutoff) {
      txConditions.push(gte(pointsTransactions.createdAt, cutoff))
    }

    const [txRows, [outstandingResult]] = await Promise.all([
      db
        .select({
          type: pointsTransactions.type,
          total: sql<number>`sum(abs(${pointsTransactions.points}))`.as('total'),
        })
        .from(pointsTransactions)
        .where(and(...txConditions))
        .groupBy(pointsTransactions.type),

      db
        .select({
          value: sql<number>`coalesce(sum(${workspaceMembers.pointsRedeemableBalance}), 0)`.as('outstanding'),
        })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.status, 'active'),
          ),
        ),
    ])

    const byType = new Map(txRows.map((r) => [r.type, Number(r.total)]))

    return {
      pointsIssued: byType.get('allowance_grant') ?? 0,
      pointsGiven: byType.get('given') ?? 0,
      pointsRedeemed: byType.get('redeemed') ?? 0,
      outstandingBalance: Number(outstandingResult?.value ?? 0),
    }
  })

// ── Upcoming Milestones ──────────────────────────────────────────────────

export const getUpcomingMilestones = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)

    const now = new Date()
    const year = now.getUTCFullYear()

    const rows = await db
      .select({
        memberId: workspaceMembers.id,
        memberName: users.displayName,
        memberNameFallback: users.name,
        dateOfBirth: workspaceMembers.dateOfBirth,
        employmentStartDate: workspaceMembers.employmentStartDate,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
          sql`(${workspaceMembers.dateOfBirth} IS NOT NULL OR ${workspaceMembers.employmentStartDate} IS NOT NULL)`,
        ),
      )
      .limit(1000)

    type Milestone = {
      memberId: string
      memberName: string | null
      type: 'birthday' | 'work_anniversary'
      daysUntil: number
      yearsOfService: number | null
    }

    const milestones: Milestone[] = []

    for (const r of rows) {
      const name = r.memberName || r.memberNameFallback || null

      if (r.dateOfBirth) {
        const dob = new Date(r.dateOfBirth + 'T00:00:00Z')
        const nextBday = new Date(Date.UTC(year, dob.getUTCMonth(), dob.getUTCDate()))
        if (nextBday < now) nextBday.setUTCFullYear(year + 1)
        const daysUntil = Math.round((nextBday.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        if (daysUntil <= 30) {
          milestones.push({ memberId: r.memberId, memberName: name, type: 'birthday', daysUntil, yearsOfService: null })
        }
      }

      if (r.employmentStartDate) {
        const start = new Date(r.employmentStartDate + 'T00:00:00Z')
        const nextAnniv = new Date(Date.UTC(year, start.getUTCMonth(), start.getUTCDate()))
        if (nextAnniv < now) nextAnniv.setUTCFullYear(year + 1)
        const daysUntil = Math.round((nextAnniv.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        const yearsOfService = nextAnniv.getUTCFullYear() - start.getUTCFullYear()
        if (daysUntil <= 30 && yearsOfService >= 1) {
          milestones.push({ memberId: r.memberId, memberName: name, type: 'work_anniversary', daysUntil, yearsOfService })
        }
      }
    }

    milestones.sort((a, b) => a.daysUntil - b.daysUntil)

    return { milestones: milestones.slice(0, 20) }
  })
