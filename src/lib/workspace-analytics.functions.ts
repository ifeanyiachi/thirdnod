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
  nodReactions,
  nodResponses,
  workspaceValues,
  workspaceMembers,
  workspaces,
  pointsTransactions,
  recognitionVotes,
  users,
  orgTeamMembers,
  departments,
  milestoneEvents,
  milestoneMessages,
  milestoneMessageReactions,
  memberDepartures,
  memberActivitySnapshots,
  workspaceDailyMetrics,
  memberDailyMetrics,
  awardPrograms,
  awardProgramCycles,
  awardNominations,
  awardNominationVotes,
  badgeDefinitions,
  memberBadges,
} from './db/schema'
import { requirePermission } from './workspace-auth'
import { DEFAULT_WEIGHTS, type EngagementWeights } from './services/engagement'
import { getOrSetCached } from './cache'

const dateRangeSchema = z.object({
  slug: z.string(),
  dateRange: z.enum(['month', 'quarter', 'year', 'all']).optional(),
  departmentId: z.uuid().optional(),
  teamId: z.uuid().optional(),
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

async function resolveFilteredUserIds(
  workspaceId: string,
  departmentId?: string,
  teamId?: string,
): Promise<string[] | null> {
  if (!departmentId && !teamId) return null

  if (teamId) {
    const rows = await db
      .select({ userId: workspaceMembers.userId })
      .from(orgTeamMembers)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, orgTeamMembers.memberId))
      .where(
        and(
          eq(orgTeamMembers.teamId, teamId),
          eq(workspaceMembers.workspaceId, workspaceId),
        ),
      )
    return rows.map((r) => r.userId)
  }

  const rows = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.departmentId, departmentId!),
      ),
    )
  return rows.map((r) => r.userId)
}

function senderIdFilter(userIds: string[] | null) {
  if (!userIds) return undefined
  if (userIds.length === 0) return sql`false`
  return sql`${nods.senderId} IN (${sql.join(userIds.map((id) => sql`${id}`), sql`, `)})`
}

async function getAnalyticsOverviewFromReadModels(
  workspaceId: string,
  cutoff: Date | null,
) {
  const metricCutoff = cutoff ? cutoff.toISOString().slice(0, 10) : null
  const workspaceMetricConditions = [eq(workspaceDailyMetrics.workspaceId, workspaceId)]
  const memberMetricConditions = [eq(memberDailyMetrics.workspaceId, workspaceId)]
  if (metricCutoff) {
    workspaceMetricConditions.push(gte(workspaceDailyMetrics.metricDate, metricCutoff))
    memberMetricConditions.push(gte(memberDailyMetrics.metricDate, metricCutoff))
  }

  const [
    [aggregate],
    [memberCount],
    [givers],
    [engaged],
    weeklyTrend,
  ] = await Promise.all([
    db
      .select({
        totalNods: sql<number>`coalesce(sum(${workspaceDailyMetrics.nodsPublished}), 0)::int`,
      })
      .from(workspaceDailyMetrics)
      .where(and(...workspaceMetricConditions)),
    db
      .select({ value: count() })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.status, 'active'),
        ),
      ),
    db
      .select({ value: sql<number>`count(distinct ${memberDailyMetrics.memberId})::int` })
      .from(memberDailyMetrics)
      .where(
        and(
          ...memberMetricConditions,
          sql`${memberDailyMetrics.nodsSent} > 0`,
        ),
      ),
    db
      .select({ value: sql<number>`count(distinct ${memberDailyMetrics.memberId})::int` })
      .from(memberDailyMetrics)
      .where(
        and(
          ...memberMetricConditions,
          sql`(
            ${memberDailyMetrics.nodsSent} > 0 OR
            ${memberDailyMetrics.nodsReceived} > 0 OR
            ${memberDailyMetrics.reactionsGiven} > 0 OR
            ${memberDailyMetrics.commentsGiven} > 0 OR
            ${memberDailyMetrics.votesGiven} > 0
          )`,
        ),
      ),
    db
      .select({
        week: sql<string>`to_char(date_trunc('week', ${workspaceDailyMetrics.metricDate}), 'YYYY-MM-DD')`.as('week'),
        count: sql<number>`sum(${workspaceDailyMetrics.nodsPublished})::int`.as('nod_count'),
      })
      .from(workspaceDailyMetrics)
      .where(and(...workspaceMetricConditions))
      .groupBy(sql`date_trunc('week', ${workspaceDailyMetrics.metricDate})`)
      .orderBy(asc(sql`date_trunc('week', ${workspaceDailyMetrics.metricDate})`)),
  ])

  const totalNods = Number(aggregate?.totalNods ?? 0)
  const totalMembers = Number(memberCount?.value ?? 0)
  const activeGivers = Number(givers?.value ?? 0)
  const engagedUsers = Number(engaged?.value ?? 0)

  return {
    participationRate: totalMembers > 0 ? Math.round((activeGivers / totalMembers) * 100) : 0,
    engagementRate: totalMembers > 0 ? Math.round((engagedUsers / totalMembers) * 100) : 0,
    totalNods,
    avgPerMember: totalMembers > 0 ? Math.round((totalNods / totalMembers) * 10) / 10 : 0,
    activeGivers,
    weeklyTrend: weeklyTrend.map((row) => ({
      week: row.week,
      count: Number(row.count),
    })),
  }
}

export async function getAnalyticsOverviewForWorkspace(
  workspaceId: string,
  dateRange: 'month' | 'quarter' | 'year' | 'all' = 'month',
) {
  return getOrSetCached({
    namespace: 'analytics',
    key: `${workspaceId}:${dateRange}`,
    ttlMs: 60_000,
    loader: () => getAnalyticsOverviewFromReadModels(workspaceId, getDateCutoff(dateRange)),
  })
}

// ── Overview ──────────────────────────────────────────────────────────────

export const getAnalyticsOverview = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)
    if (!data.departmentId && !data.teamId) {
      return getAnalyticsOverviewForWorkspace(workspace.id, data.dateRange ?? 'month')
    }
    const filteredUserIds = await resolveFilteredUserIds(workspace.id, data.departmentId, data.teamId)
    const conditions = publishedNodConditions(workspace.id, cutoff)
    const senderFilter = senderIdFilter(filteredUserIds)
    if (senderFilter) conditions.push(senderFilter)

    const cutoffSql = cutoff ? sql`AND ${nods.publishedAt} >= ${cutoff}` : sql``
    const filterSql = filteredUserIds?.length
      ? sql`AND ${nods.senderId} IN (${sql.join(filteredUserIds.map((id) => sql`${id}`), sql`, `)})`
      : filteredUserIds && filteredUserIds.length === 0
        ? sql`AND false`
        : sql``

    const [
      [totalResult],
      [giversResult],
      [memberCountResult],
      engagementResult,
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
      db.execute<{ value: number }>(sql`
        SELECT count(DISTINCT user_id) AS value FROM (
          SELECT ${nods.senderId} AS user_id FROM ${nods}
            WHERE ${nods.workspaceId} = ${workspace.id} AND ${nods.status} = 'published' AND ${nods.deletedAt} IS NULL ${cutoffSql} ${filterSql}
          UNION
          SELECT ${nodReactions.userId} AS user_id FROM ${nodReactions}
            INNER JOIN ${nods} ON ${nods.id} = ${nodReactions.nodId}
            WHERE ${nods.workspaceId} = ${workspace.id} AND ${nods.status} = 'published' AND ${nods.deletedAt} IS NULL ${cutoffSql} ${filterSql}
          UNION
          SELECT ${nodResponses.userId} AS user_id FROM ${nodResponses}
            INNER JOIN ${nods} ON ${nods.id} = ${nodResponses.nodId}
            WHERE ${nods.workspaceId} = ${workspace.id} AND ${nods.status} = 'published' AND ${nods.deletedAt} IS NULL ${cutoffSql} ${filterSql}
          UNION
          SELECT wm.user_id FROM ${recognitionVotes}
            INNER JOIN ${workspaceMembers} AS wm ON wm.id = ${recognitionVotes.voterMemberId}
            WHERE ${recognitionVotes.workspaceId} = ${workspace.id}
              ${cutoff ? sql`AND ${recognitionVotes.createdAt} >= ${cutoff}` : sql``}
              ${filteredUserIds?.length ? sql`AND wm.user_id IN (${sql.join(filteredUserIds.map((id) => sql`${id}`), sql`, `)})` : filteredUserIds && filteredUserIds.length === 0 ? sql`AND false` : sql``}
        ) AS engaged
      `),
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
            senderFilter,
          ),
        )
        .groupBy(sql`date_trunc('week', ${nods.publishedAt})`)
        .orderBy(asc(sql`date_trunc('week', ${nods.publishedAt})`)),
    ])

    const totalNods = totalResult?.value ?? 0
    const activeGivers = Number(giversResult?.value ?? 0)
    const totalMembers = memberCountResult?.value ?? 1
    const engagedUsers = Number(engagementResult.rows[0]?.value ?? 0)
    const participationRate = totalMembers > 0
      ? Math.round((activeGivers / totalMembers) * 100)
      : 0
    const engagementRate = totalMembers > 0
      ? Math.round((engagedUsers / totalMembers) * 100)
      : 0
    const avgPerMember = totalMembers > 0
      ? Math.round((Number(totalNods) / totalMembers) * 10) / 10
      : 0

    return {
      participationRate,
      engagementRate,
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
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)
    const filteredUserIds = await resolveFilteredUserIds(workspace.id, data.departmentId, data.teamId)

    const conditions = [
      eq(nods.workspaceId, workspace.id),
      eq(nods.status, 'published'),
      isNull(nods.deletedAt),
    ]
    if (cutoff) {
      conditions.push(gte(nods.publishedAt, cutoff))
    }
    const sf = senderIdFilter(filteredUserIds)
    if (sf) conditions.push(sf)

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

// ── Value Gap Analysis ───────────────────────────────────────────────────

export const getValueGapAnalysis = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)
    const filteredUserIds = await resolveFilteredUserIds(workspace.id, data.departmentId, data.teamId)

    const cutoffSql = cutoff ? sql`AND ${nods.publishedAt} >= ${cutoff}` : sql``
    const filterSql = filteredUserIds?.length
      ? sql`AND ${nods.senderId} IN (${sql.join(filteredUserIds.map((id) => sql`${id}`), sql`, `)})`
      : filteredUserIds && filteredUserIds.length === 0
        ? sql`AND false`
        : sql``

    const rows = await db.execute<{
      id: string
      name: string
      emoji: string | null
      color: string | null
      count: number
    }>(sql`
      SELECT
        wv.id,
        wv.name,
        wv.emoji,
        wv.color,
        coalesce(tag_counts.tag_count, 0)::int AS count
      FROM ${workspaceValues} wv
      LEFT JOIN (
        SELECT nvt.workspace_value_id, count(*) AS tag_count
        FROM ${nodValueTags} nvt
        INNER JOIN ${nods} ON ${nods.id} = nvt.nod_id
        WHERE ${nods.workspaceId} = ${workspace.id}
          AND ${nods.status} = 'published'
          AND ${nods.deletedAt} IS NULL
          ${cutoffSql}
          ${filterSql}
        GROUP BY nvt.workspace_value_id
      ) tag_counts ON tag_counts.workspace_value_id = wv.id
      WHERE wv.workspace_id = ${workspace.id}
        AND wv.is_active = true
      ORDER BY count ASC, wv.display_order ASC
    `)

    const values = rows.rows.map((r) => ({
      id: r.id,
      name: r.name,
      emoji: r.emoji,
      color: r.color,
      count: Number(r.count),
    }))

    const totalTags = values.reduce((sum, v) => sum + v.count, 0)
    const avgCount = values.length > 0 ? totalTags / values.length : 0

    return {
      values: values.map((v) => ({
        ...v,
        percentageOfTotal: totalTags > 0 ? Math.round((v.count / totalTags) * 100) : 0,
        isGap: v.count < avgCount * 0.1,
      })),
      totalTags,
      avgCount: Math.round(avgCount * 10) / 10,
    }
  })

// ── Value People Breakdown ──────────────────────────────────────────────

const valuePeopleSchema = z.object({
  slug: z.string(),
  valueId: z.uuid(),
  dateRange: z.enum(['month', 'quarter', 'year', 'all']).optional(),
  departmentId: z.uuid().optional(),
  teamId: z.uuid().optional(),
})

export const getValuePeopleBreakdown = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => valuePeopleSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)
    const filteredUserIds = await resolveFilteredUserIds(workspace.id, data.departmentId, data.teamId)

    const cutoffSql = cutoff ? sql`AND ${nods.publishedAt} >= ${cutoff}` : sql``
    const filterSql = filteredUserIds?.length
      ? sql`AND ${nods.senderId} IN (${sql.join(filteredUserIds.map((id) => sql`${id}`), sql`, `)})`
      : filteredUserIds && filteredUserIds.length === 0
        ? sql`AND false`
        : sql``

    const [giverRows, receiverRows] = await Promise.all([
      db.execute<{
        user_id: string
        name: string | null
        display_name: string | null
        image: string | null
        count: number
      }>(sql`
        SELECT
          ${nods.senderId} AS user_id,
          ${users.name} AS name,
          ${users.displayName} AS display_name,
          ${users.image} AS image,
          count(*)::int AS count
        FROM ${nodValueTags} nvt
        INNER JOIN ${nods} ON ${nods.id} = nvt.nod_id
        INNER JOIN ${users} ON ${users.id} = ${nods.senderId}
        WHERE nvt.workspace_value_id = ${data.valueId}
          AND ${nods.workspaceId} = ${workspace.id}
          AND ${nods.status} = 'published'
          AND ${nods.deletedAt} IS NULL
          ${cutoffSql}
          ${filterSql}
        GROUP BY ${nods.senderId}, ${users.name}, ${users.displayName}, ${users.image}
        ORDER BY count DESC
        LIMIT 5
      `),
      db.execute<{
        user_id: string
        name: string | null
        display_name: string | null
        image: string | null
        count: number
      }>(sql`
        SELECT
          nr.recipient_user_id AS user_id,
          ${users.name} AS name,
          ${users.displayName} AS display_name,
          ${users.image} AS image,
          count(*)::int AS count
        FROM ${nodValueTags} nvt
        INNER JOIN ${nods} ON ${nods.id} = nvt.nod_id
        INNER JOIN ${nodRecipients} nr ON nr.nod_id = ${nods.id}
        INNER JOIN ${users} ON ${users.id} = nr.recipient_user_id
        WHERE nvt.workspace_value_id = ${data.valueId}
          AND ${nods.workspaceId} = ${workspace.id}
          AND ${nods.status} = 'published'
          AND ${nods.deletedAt} IS NULL
          AND nr.recipient_user_id IS NOT NULL
          ${cutoffSql}
          ${filterSql}
        GROUP BY nr.recipient_user_id, ${users.name}, ${users.displayName}, ${users.image}
        ORDER BY count DESC
        LIMIT 5
      `),
    ])

    const mapRow = (r: { user_id: string; name: string | null; display_name: string | null; image: string | null; count: number }) => ({
      userId: r.user_id,
      name: r.display_name || r.name || null,
      image: r.image,
      count: Number(r.count),
    })

    return {
      topGivers: giverRows.rows.map(mapRow),
      topReceivers: receiverRows.rows.map(mapRow),
    }
  })

// ── Value Trends ────────────────────────────────────────────────────────

export const getValueTrends = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const filteredUserIds = await resolveFilteredUserIds(workspace.id, data.departmentId, data.teamId)

    const filterSql = filteredUserIds?.length
      ? sql`AND ${nods.senderId} IN (${sql.join(filteredUserIds.map((id) => sql`${id}`), sql`, `)})`
      : filteredUserIds && filteredUserIds.length === 0
        ? sql`AND false`
        : sql``

    const rows = await db.execute<{
      week: string
      value_id: string
      value_name: string
      value_emoji: string | null
      value_color: string | null
      count: number
    }>(sql`
      SELECT
        to_char(date_trunc('week', ${nods.publishedAt}), 'YYYY-MM-DD') AS week,
        wv.id AS value_id,
        wv.name AS value_name,
        wv.emoji AS value_emoji,
        wv.color AS value_color,
        count(*)::int AS count
      FROM ${nodValueTags} nvt
      INNER JOIN ${nods} ON ${nods.id} = nvt.nod_id
      INNER JOIN ${workspaceValues} wv ON wv.id = nvt.workspace_value_id
      WHERE ${nods.workspaceId} = ${workspace.id}
        AND ${nods.status} = 'published'
        AND ${nods.deletedAt} IS NULL
        AND ${nods.publishedAt} >= now() - interval '12 weeks'
        AND wv.is_active = true
        ${filterSql}
      GROUP BY week, wv.id, wv.name, wv.emoji, wv.color
      ORDER BY week ASC
    `)

    const valueMap = new Map<string, { name: string; emoji: string | null; color: string | null }>()
    const weekMap = new Map<string, Record<string, number>>()

    for (const r of rows.rows) {
      if (!valueMap.has(r.value_id)) {
        valueMap.set(r.value_id, { name: r.value_name, emoji: r.value_emoji, color: r.value_color })
      }
      const key = r.week
      if (!weekMap.has(key)) weekMap.set(key, {})
      weekMap.get(key)![r.value_name] = Number(r.count)
    }

    const values = Array.from(valueMap.entries()).map(([id, v]) => ({
      id,
      name: v.name,
      emoji: v.emoji,
      color: v.color,
    }))

    const weeks = Array.from(weekMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, counts]) => {
        const label = new Date(week + 'T00:00:00Z').toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        })
        const entry: Record<string, string | number> = { week: label }
        for (const v of values) {
          entry[v.name] = counts[v.name] ?? 0
        }
        return entry
      })

    return { weeks, values }
  })

// ── Cross-Department Value Map ──────────────────────────────────────────

export const getCrossDepartmentValueMap = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const cutoffSql = cutoff ? sql`AND ${nods.publishedAt} >= ${cutoff}` : sql``

    const rows = await db.execute<{
      department_name: string
      value_name: string
      value_emoji: string | null
      count: number
    }>(sql`
      SELECT
        coalesce(d.name, 'Unassigned') AS department_name,
        wv.name AS value_name,
        wv.emoji AS value_emoji,
        count(*)::int AS count
      FROM ${nodValueTags} nvt
      INNER JOIN ${nods} ON ${nods.id} = nvt.nod_id
      INNER JOIN ${workspaceValues} wv ON wv.id = nvt.workspace_value_id
      INNER JOIN ${workspaceMembers} wm
        ON wm.user_id = ${nods.senderId}
        AND wm.workspace_id = ${workspace.id}
      LEFT JOIN ${departments} d ON d.id = wm.department_id
      WHERE ${nods.workspaceId} = ${workspace.id}
        AND ${nods.status} = 'published'
        AND ${nods.deletedAt} IS NULL
        AND wv.is_active = true
        ${cutoffSql}
      GROUP BY d.name, wv.name, wv.emoji
      ORDER BY d.name ASC, count DESC
    `)

    const deptMap = new Map<string, { value: string; emoji: string | null; count: number }[]>()
    const allValues = new Set<string>()

    for (const r of rows.rows) {
      allValues.add(r.value_name)
      if (!deptMap.has(r.department_name)) deptMap.set(r.department_name, [])
      deptMap.get(r.department_name)!.push({
        value: r.value_name,
        emoji: r.value_emoji,
        count: Number(r.count),
      })
    }

    const departmentNames = Array.from(deptMap.keys()).sort()
    const valueNames = Array.from(allValues).sort()

    const matrix = departmentNames.map((dept) => {
      const valueCounts = deptMap.get(dept) ?? []
      const countMap = new Map(valueCounts.map((v) => [v.value, v.count]))
      const entry: Record<string, string | number> = { department: dept }
      for (const v of valueNames) {
        entry[v] = countMap.get(v) ?? 0
      }
      return entry
    })

    return { matrix, departmentNames, valueNames }
  })

// ── People Insights ───────────────────────────────────────────────────────

export const getPeopleInsights = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)
    const filteredUserIds = await resolveFilteredUserIds(workspace.id, data.departmentId, data.teamId)

    const nodConditions = [
      eq(nods.workspaceId, workspace.id),
      eq(nods.status, 'published'),
      isNull(nods.deletedAt),
    ]
    if (cutoff) {
      nodConditions.push(gte(nods.publishedAt, cutoff))
    }
    const sf = senderIdFilter(filteredUserIds)
    if (sf) nodConditions.push(sf)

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
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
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
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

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

// ── Department Breakdown ─────────────────────────────────────────────────

export const getDepartmentBreakdown = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const nodConditions = [
      eq(nods.workspaceId, workspace.id),
      eq(nods.status, 'published'),
      isNull(nods.deletedAt),
    ]
    if (cutoff) {
      nodConditions.push(gte(nods.publishedAt, cutoff))
    }

    const rows = await db
      .select({
        department: workspaceMembers.department,
        count: sql<number>`count(*)`.as('dept_count'),
      })
      .from(nods)
      .innerJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.userId, nods.senderId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .where(and(...nodConditions))
      .groupBy(workspaceMembers.department)
      .orderBy(desc(sql`count(*)`))
      .limit(15)

    return {
      departments: rows.map((r) => ({
        department: r.department ?? 'Unassigned',
        count: Number(r.count),
      })),
    }
  })

// ── Highlight Analytics ──────────────────────────────────────────────────

export const getHighlightAnalytics = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)
    const filteredUserIds = await resolveFilteredUserIds(workspace.id, data.departmentId, data.teamId)

    const highlightConditions = [
      eq(nods.workspaceId, workspace.id),
      eq(nods.postType, 'highlight'),
      eq(nods.status, 'published'),
      isNull(nods.deletedAt),
    ]
    if (cutoff) highlightConditions.push(gte(nods.publishedAt, cutoff))
    const sf = senderIdFilter(filteredUserIds)
    if (sf) highlightConditions.push(sf)

    const pointsConditions = [
      eq(pointsTransactions.type, 'highlight_received'),
      eq(nods.workspaceId, workspace.id),
      ...(cutoff ? [gte(pointsTransactions.createdAt, cutoff)] : []),
    ]
    if (sf) pointsConditions.push(sf)

    const [countResult, pointsResult, topCreators] = await Promise.all([
      db
        .select({ value: count() })
        .from(nods)
        .where(and(...highlightConditions)),
      db
        .select({
          total: sql<number>`coalesce(sum(${pointsTransactions.points}), 0)`,
        })
        .from(pointsTransactions)
        .innerJoin(nods, eq(nods.id, pointsTransactions.nodId))
        .where(and(...pointsConditions)),
      db
        .select({
          senderId: nods.senderId,
          name: users.name,
          image: users.image,
          count: count(),
        })
        .from(nods)
        .innerJoin(users, eq(users.id, nods.senderId))
        .where(and(...highlightConditions))
        .groupBy(nods.senderId, users.name, users.image)
        .orderBy(desc(count()))
        .limit(5),
    ])

    return {
      totalHighlights: Number(countResult[0]?.value ?? 0),
      pointsViaHighlights: Number(pointsResult[0]?.total ?? 0),
      topCreators: topCreators.map((c) => ({
        senderId: c.senderId,
        name: c.name,
        image: c.image,
        count: Number(c.count),
      })),
    }
  })


// ── Milestone Analytics ─────────────────────────────────────────────────

export const getMilestoneAnalytics = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const eventConditions = [
      eq(milestoneEvents.workspaceId, workspace.id),
      sql`${milestoneEvents.status} IN ('auto_posted', 'notified', 'completed')`,
    ]
    if (cutoff) {
      eventConditions.push(gte(milestoneEvents.createdAt, cutoff))
    }

    const [totalsRow] = await db
      .select({
        totalEvents: count(),
        birthdayCount: sql<number>`count(*) filter (where ${milestoneEvents.type} = 'birthday')`,
        anniversaryCount: sql<number>`count(*) filter (where ${milestoneEvents.type} = 'work_anniversary')`,
      })
      .from(milestoneEvents)
      .where(and(...eventConditions))

    const eventIds = await db
      .select({ id: milestoneEvents.id })
      .from(milestoneEvents)
      .where(and(...eventConditions))

    const ids = eventIds.map((e) => e.id)
    let totalMessages = 0
    let totalReactions = 0
    let uniqueContributors = 0
    const topContributors: Array<{
      memberId: string
      name: string | null
      image: string | null
      contributions: number
      reactionsGiven: number
    }> = []

    if (ids.length > 0) {
      const [msgRow] = await db
        .select({
          totalMessages: count(),
          uniqueAuthors: sql<number>`count(distinct ${milestoneMessages.authorMemberId})`,
        })
        .from(milestoneMessages)
        .where(sql`${milestoneMessages.milestoneEventId} IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`)

      totalMessages = Number(msgRow?.totalMessages ?? 0)
      uniqueContributors = Number(msgRow?.uniqueAuthors ?? 0)

      const [rxnRow] = await db
        .select({ total: count() })
        .from(milestoneMessageReactions)
        .innerJoin(milestoneMessages, eq(milestoneMessages.id, milestoneMessageReactions.messageId))
        .where(sql`${milestoneMessages.milestoneEventId} IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`)

      totalReactions = Number(rxnRow?.total ?? 0)

      const contributorRows = await db
        .select({
          memberId: milestoneMessages.authorMemberId,
          name: sql<string | null>`coalesce(${users.displayName}, ${users.name})`,
          image: users.image,
          contributions: count(),
        })
        .from(milestoneMessages)
        .innerJoin(workspaceMembers, eq(workspaceMembers.id, milestoneMessages.authorMemberId))
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(sql`${milestoneMessages.milestoneEventId} IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`)
        .groupBy(milestoneMessages.authorMemberId, users.displayName, users.name, users.image)
        .orderBy(desc(count()))
        .limit(10)

      for (const r of contributorRows) {
        const [rxn] = await db
          .select({ total: count() })
          .from(milestoneMessageReactions)
          .innerJoin(milestoneMessages, eq(milestoneMessages.id, milestoneMessageReactions.messageId))
          .where(
            and(
              eq(milestoneMessageReactions.memberId, r.memberId),
              sql`${milestoneMessages.milestoneEventId} IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`,
            ),
          )

        topContributors.push({
          memberId: r.memberId,
          name: r.name,
          image: r.image,
          contributions: Number(r.contributions),
          reactionsGiven: Number(rxn?.total ?? 0),
        })
      }
    }

    const avgMessagesPerEvent = ids.length > 0 ? Math.round((totalMessages / ids.length) * 10) / 10 : 0

    const activeMembers = await db
      .select({ total: count() })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    const totalActive = Number(activeMembers[0]?.total ?? 0)
    const participationRate = totalActive > 0 && uniqueContributors > 0
      ? Math.round((uniqueContributors / totalActive) * 100)
      : 0

    return {
      totalEvents: Number(totalsRow?.totalEvents ?? 0),
      birthdayCount: Number(totalsRow?.birthdayCount ?? 0),
      anniversaryCount: Number(totalsRow?.anniversaryCount ?? 0),
      totalMessages,
      totalReactions,
      uniqueContributors,
      avgMessagesPerEvent,
      participationRate,
      topContributors,
    }
  })


// ── Turnover Overview ──────────────────────────────────────────────────

export const getTurnoverOverview = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const departureConditions = [eq(memberDepartures.workspaceId, workspace.id)]
    if (cutoff) departureConditions.push(gte(memberDepartures.departureDate, cutoff.toISOString().split('T')[0]!))
    if (data.departmentId) departureConditions.push(eq(memberDepartures.departmentId, data.departmentId))

    const [[totalsRow], monthlyRows] = await Promise.all([
      db
        .select({
          totalDepartures: count(),
          avgTenure: sql<number>`coalesce(avg(${memberDepartures.tenureMonths}), 0)::int`,
          voluntaryCount: sql<number>`count(*) filter (where ${memberDepartures.departureType} = 'resigned')`,
        })
        .from(memberDepartures)
        .where(and(...departureConditions)),

      db
        .select({
          month: sql<string>`to_char(${memberDepartures.departureDate}::date, 'YYYY-MM')`.as('month'),
          departures: count(),
        })
        .from(memberDepartures)
        .where(
          and(
            eq(memberDepartures.workspaceId, workspace.id),
            gte(memberDepartures.departureDate, sql`(current_date - interval '12 months')::date`),
            ...(data.departmentId ? [eq(memberDepartures.departmentId, data.departmentId)] : []),
          ),
        )
        .groupBy(sql`to_char(${memberDepartures.departureDate}::date, 'YYYY-MM')`)
        .orderBy(asc(sql`to_char(${memberDepartures.departureDate}::date, 'YYYY-MM')`)),
    ])

    const [headcountRow] = await db
      .select({ value: count() })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    const totalDepartures = Number(totalsRow?.totalDepartures ?? 0)
    const headcount = Number(headcountRow?.value ?? 1)
    const avgHeadcount = headcount + totalDepartures / 2
    const turnoverRate = avgHeadcount > 0
      ? Math.round((totalDepartures / avgHeadcount) * 1000) / 10
      : 0
    const voluntaryRate = totalDepartures > 0
      ? Math.round((Number(totalsRow?.voluntaryCount ?? 0) / totalDepartures) * 1000) / 10
      : 0

    const monthlyTrend = monthlyRows.map((r) => ({
      month: r.month,
      departures: Number(r.departures),
      headcount,
      rate: headcount > 0
        ? Math.round((Number(r.departures) / headcount) * 1000) / 10
        : 0,
    }))

    return {
      totalDepartures,
      turnoverRate,
      avgTenureMonths: Number(totalsRow?.avgTenure ?? 0),
      voluntaryRate,
      monthlyTrend,
    }
  })

// ── Engagement Distribution ────────────────────────────────────────────

export const getEngagementDistribution = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

    const memberConditions = [
      eq(workspaceMembers.workspaceId, workspace.id),
      eq(workspaceMembers.status, 'active'),
    ]
    if (data.departmentId) memberConditions.push(eq(workspaceMembers.departmentId, data.departmentId))

    const [tierRows, [statsRow], [declineRow]] = await Promise.all([
      db
        .select({
          tier: workspaceMembers.lastEngagementTier,
          count: count(),
        })
        .from(workspaceMembers)
        .where(and(...memberConditions))
        .groupBy(workspaceMembers.lastEngagementTier),

      db
        .select({
          avgScore: sql<number>`coalesce(avg(${workspaceMembers.lastEngagementScore}::numeric), 0)`,
          totalScored: sql<number>`count(*) filter (where ${workspaceMembers.lastEngagementScore} is not null)`,
        })
        .from(workspaceMembers)
        .where(and(...memberConditions)),

      db
        .select({ count: count() })
        .from(memberActivitySnapshots)
        .innerJoin(workspaceMembers, eq(workspaceMembers.id, memberActivitySnapshots.memberId))
        .where(
          and(
            eq(memberActivitySnapshots.workspaceId, workspace.id),
            sql`${memberActivitySnapshots.declineFlag} is not null`,
            sql`${memberActivitySnapshots.weekStart} >= (current_date - interval '7 days')::date`,
            ...(data.departmentId ? [eq(workspaceMembers.departmentId, data.departmentId)] : []),
          ),
        ),
    ])

    const total = tierRows.reduce((sum, r) => sum + Number(r.count), 0)
    const tiers = tierRows.map((r) => ({
      tier: r.tier ?? 'unscored',
      count: Number(r.count),
      percentage: total > 0 ? Math.round((Number(r.count) / total) * 1000) / 10 : 0,
    }))

    const atRiskCount = tierRows
      .filter((r) => r.tier === 'at_risk' || r.tier === 'disengaged')
      .reduce((sum, r) => sum + Number(r.count), 0)

    const ranges = ['0-20', '20-40', '40-60', '60-80', '80-100']
    const scoreDistribution = await db.execute<{ range: string; count: number }>(sql`
      SELECT
        CASE
          WHEN ${workspaceMembers.lastEngagementScore}::numeric < 20 THEN '0-20'
          WHEN ${workspaceMembers.lastEngagementScore}::numeric < 40 THEN '20-40'
          WHEN ${workspaceMembers.lastEngagementScore}::numeric < 60 THEN '40-60'
          WHEN ${workspaceMembers.lastEngagementScore}::numeric < 80 THEN '60-80'
          ELSE '80-100'
        END AS range,
        count(*)::int AS count
      FROM ${workspaceMembers}
      WHERE ${workspaceMembers.workspaceId} = ${workspace.id}
        AND ${workspaceMembers.status} = 'active'
        AND ${workspaceMembers.lastEngagementScore} IS NOT NULL
        ${data.departmentId ? sql`AND ${workspaceMembers.departmentId} = ${data.departmentId}` : sql``}
      GROUP BY range
      ORDER BY range
    `)

    const distMap = new Map(scoreDistribution.rows.map((r) => [r.range, Number(r.count)]))

    return {
      tiers,
      atRiskCount,
      declineCount: Number(declineRow?.count ?? 0),
      avgScore: Math.round(Number(statsRow?.avgScore ?? 0) * 10) / 10,
      scoreDistribution: ranges.map((range) => ({
        range,
        count: distMap.get(range) ?? 0,
      })),
    }
  })

// ── Engagement Trends ──────────────────────────────────────────────────

export const getEngagementTrends = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

    const deptFilter = data.departmentId
      ? sql`AND wm.department_id = ${data.departmentId}`
      : sql``

    const [weeklyRows, tierRows] = await Promise.all([
      db.execute<{ week: string; avg_score: number; member_count: number }>(sql`
        SELECT
          mas.week_start AS week,
          round(avg(mas.engagement_score::numeric), 1) AS avg_score,
          count(distinct mas.member_id)::int AS member_count
        FROM ${memberActivitySnapshots} mas
        INNER JOIN ${workspaceMembers} wm ON wm.id = mas.member_id
        WHERE mas.workspace_id = ${workspace.id}
          AND mas.week_start >= (current_date - interval '12 weeks')::date
          ${deptFilter}
        GROUP BY mas.week_start
        ORDER BY mas.week_start ASC
      `),

      db.execute<{
        week: string
        thriving: number
        healthy: number
        cooling: number
        at_risk: number
        disengaged: number
      }>(sql`
        SELECT
          mas.week_start AS week,
          count(*) filter (where mas.engagement_tier = 'thriving')::int AS thriving,
          count(*) filter (where mas.engagement_tier = 'healthy')::int AS healthy,
          count(*) filter (where mas.engagement_tier = 'cooling')::int AS cooling,
          count(*) filter (where mas.engagement_tier = 'at_risk')::int AS at_risk,
          count(*) filter (where mas.engagement_tier = 'disengaged')::int AS disengaged
        FROM ${memberActivitySnapshots} mas
        INNER JOIN ${workspaceMembers} wm ON wm.id = mas.member_id
        WHERE mas.workspace_id = ${workspace.id}
          AND mas.week_start >= (current_date - interval '12 weeks')::date
          ${deptFilter}
        GROUP BY mas.week_start
        ORDER BY mas.week_start ASC
      `),
    ])

    return {
      weeklyAvgScore: weeklyRows.rows.map((r) => ({
        week: r.week,
        avgScore: Number(r.avg_score),
        memberCount: Number(r.member_count),
      })),
      tierBreakdown: tierRows.rows.map((r) => ({
        week: r.week,
        thriving: Number(r.thriving),
        healthy: Number(r.healthy),
        cooling: Number(r.cooling),
        atRisk: Number(r.at_risk),
        disengaged: Number(r.disengaged),
      })),
    }
  })

// ── Department Turnover Map ────────────────────────────────────────────

export const getDepartmentTurnoverMap = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const cutoffSql = cutoff
      ? sql`AND md.departure_date >= ${cutoff.toISOString().split('T')[0]!}`
      : sql``

    const rows = await db.execute<{
      department_id: string
      department_name: string
      headcount: number
      departures: number
      avg_engagement: number
      at_risk_count: number
    }>(sql`
      SELECT
        d.id AS department_id,
        d.name AS department_name,
        (SELECT count(*)::int FROM ${workspaceMembers} wm
          WHERE wm.workspace_id = ${workspace.id}
            AND wm.status = 'active'
            AND wm.department_id = d.id) AS headcount,
        (SELECT count(*)::int FROM ${memberDepartures} md
          WHERE md.workspace_id = ${workspace.id}
            AND md.department_id = d.id
            ${cutoffSql}) AS departures,
        (SELECT coalesce(round(avg(wm2.last_engagement_score::numeric), 1), 0) FROM ${workspaceMembers} wm2
          WHERE wm2.workspace_id = ${workspace.id}
            AND wm2.status = 'active'
            AND wm2.department_id = d.id
            AND wm2.last_engagement_score IS NOT NULL) AS avg_engagement,
        (SELECT count(*)::int FROM ${workspaceMembers} wm3
          WHERE wm3.workspace_id = ${workspace.id}
            AND wm3.status = 'active'
            AND wm3.department_id = d.id
            AND wm3.last_engagement_tier IN ('at_risk', 'disengaged')) AS at_risk_count
      FROM ${departments} d
      WHERE d.workspace_id = ${workspace.id}
      ORDER BY departures DESC, department_name ASC
    `)

    return rows.rows.map((r) => ({
      departmentId: r.department_id,
      departmentName: r.department_name,
      headcount: Number(r.headcount),
      departures: Number(r.departures),
      turnoverRate: Number(r.headcount) > 0
        ? Math.round((Number(r.departures) / Number(r.headcount)) * 1000) / 10
        : 0,
      avgEngagementScore: Number(r.avg_engagement),
      atRiskCount: Number(r.at_risk_count),
    }))
  })

// ── Manager Engagement View ────────────────────────────────────────────

export const getManagerEngagementView = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

    const deptFilter = data.departmentId
      ? sql`AND wm.department_id = ${data.departmentId}`
      : sql``

    const rows = await db.execute<{
      manager_id: string
      manager_name: string | null
      manager_image: string | null
      direct_reports: number
      avg_score: number
      at_risk_count: number
      declining_count: number
    }>(sql`
      SELECT
        mgr.id AS manager_id,
        coalesce(u.display_name, u.name) AS manager_name,
        u.image AS manager_image,
        count(*)::int AS direct_reports,
        coalesce(round(avg(wm.last_engagement_score::numeric), 1), 0) AS avg_score,
        count(*) filter (where wm.last_engagement_tier IN ('at_risk', 'disengaged'))::int AS at_risk_count,
        (SELECT count(*)::int FROM ${memberActivitySnapshots} mas
          WHERE mas.member_id = ANY(array_agg(wm.id))
            AND mas.decline_flag IS NOT NULL
            AND mas.week_start >= (current_date - interval '7 days')::date) AS declining_count
      FROM ${workspaceMembers} wm
      INNER JOIN ${workspaceMembers} mgr ON mgr.id = wm.manager_member_id
      INNER JOIN ${users} u ON u.id = mgr.user_id
      WHERE wm.workspace_id = ${workspace.id}
        AND wm.status = 'active'
        AND wm.manager_member_id IS NOT NULL
        ${deptFilter}
      GROUP BY mgr.id, u.display_name, u.name, u.image
      ORDER BY at_risk_count DESC, avg_score ASC
    `)

    return rows.rows.map((r) => ({
      managerId: r.manager_id,
      managerName: r.manager_name,
      managerImage: r.manager_image,
      directReports: Number(r.direct_reports),
      avgScore: Number(r.avg_score),
      atRiskCount: Number(r.at_risk_count),
      decliningCount: Number(r.declining_count),
    }))
  })

// ── Tenure Risk Analysis ───────────────────────────────────────────────

export const getTenureRiskAnalysis = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const cutoffSql = cutoff
      ? sql`AND md.departure_date >= ${cutoff.toISOString().split('T')[0]!}`
      : sql``

    const deptFilter = data.departmentId
      ? sql`AND wm.department_id = ${data.departmentId}`
      : sql``
    const deptFilterDep = data.departmentId
      ? sql`AND md.department_id = ${data.departmentId}`
      : sql``

    const buckets = [
      { label: '0-3 months', min: 0, max: 3 },
      { label: '3-6 months', min: 3, max: 6 },
      { label: '6-12 months', min: 6, max: 12 },
      { label: '1-2 years', min: 12, max: 24 },
      { label: '2-5 years', min: 24, max: 60 },
      { label: '5+ years', min: 60, max: 9999 },
    ]

    const results = await Promise.all(
      buckets.map(async (b) => {
        const [[headcountRow], [departureRow], [engagementRow]] = await Promise.all([
          db.execute<{ count: number }>(sql`
            SELECT count(*)::int AS count FROM ${workspaceMembers} wm
            WHERE wm.workspace_id = ${workspace.id}
              AND wm.status = 'active'
              AND wm.employment_start_date IS NOT NULL
              AND (current_date - wm.employment_start_date::date) >= ${b.min * 30}
              AND (current_date - wm.employment_start_date::date) < ${b.max * 30}
              ${deptFilter}
          `).then((r) => r.rows),

          db.execute<{ count: number }>(sql`
            SELECT count(*)::int AS count FROM ${memberDepartures} md
            WHERE md.workspace_id = ${workspace.id}
              AND md.tenure_months >= ${b.min}
              AND md.tenure_months < ${b.max}
              ${cutoffSql}
              ${deptFilterDep}
          `).then((r) => r.rows),

          db.execute<{ avg_score: number }>(sql`
            SELECT coalesce(round(avg(wm.last_engagement_score::numeric), 1), 0) AS avg_score
            FROM ${workspaceMembers} wm
            WHERE wm.workspace_id = ${workspace.id}
              AND wm.status = 'active'
              AND wm.employment_start_date IS NOT NULL
              AND wm.last_engagement_score IS NOT NULL
              AND (current_date - wm.employment_start_date::date) >= ${b.min * 30}
              AND (current_date - wm.employment_start_date::date) < ${b.max * 30}
              ${deptFilter}
          `).then((r) => r.rows),
        ])

        const headcount = Number(headcountRow?.count ?? 0)
        const departures = Number(departureRow?.count ?? 0)

        return {
          bucket: b.label,
          headcount,
          departures,
          turnoverRate: headcount > 0
            ? Math.round((departures / headcount) * 1000) / 10
            : 0,
          avgEngagementScore: Number(engagementRow?.avg_score ?? 0),
        }
      }),
    )

    return results
  })

// ── Engagement-Attrition Correlation ───────────────────────────────────

export const getEngagementAttritionCorrelation = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const departureConditions = [eq(memberDepartures.workspaceId, workspace.id)]
    if (cutoff) departureConditions.push(gte(memberDepartures.departureDate, cutoff.toISOString().split('T')[0]!))
    if (data.departmentId) departureConditions.push(eq(memberDepartures.departmentId, data.departmentId))

    const [tierRows, [activeAvgRow], [departedAvgRow]] = await Promise.all([
      db
        .select({
          tier: memberDepartures.lastEngagementTier,
          count: count(),
        })
        .from(memberDepartures)
        .where(and(...departureConditions))
        .groupBy(memberDepartures.lastEngagementTier),

      db
        .select({
          avgScore: sql<number>`coalesce(round(avg(${workspaceMembers.lastEngagementScore}::numeric), 1), 0)`,
        })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.status, 'active'),
            sql`${workspaceMembers.lastEngagementScore} IS NOT NULL`,
          ),
        ),

      db
        .select({
          avgScore: sql<number>`coalesce(round(avg(
            CASE WHEN ${memberDepartures.lastEngagementTier} = 'thriving' THEN 90
                 WHEN ${memberDepartures.lastEngagementTier} = 'healthy' THEN 70
                 WHEN ${memberDepartures.lastEngagementTier} = 'cooling' THEN 50
                 WHEN ${memberDepartures.lastEngagementTier} = 'at_risk' THEN 30
                 WHEN ${memberDepartures.lastEngagementTier} = 'disengaged' THEN 10
                 ELSE NULL END
          ), 1), 0)`,
        })
        .from(memberDepartures)
        .where(and(...departureConditions)),
    ])

    const totalDeparted = tierRows.reduce((sum, r) => sum + Number(r.count), 0)
    const departedByTier = tierRows.map((r) => ({
      tier: r.tier ?? 'unscored',
      count: Number(r.count),
      percentage: totalDeparted > 0
        ? Math.round((Number(r.count) / totalDeparted) * 1000) / 10
        : 0,
    }))

    const lowEngagementDepartures = tierRows
      .filter((r) => r.tier === 'at_risk' || r.tier === 'disengaged' || r.tier === 'cooling')
      .reduce((sum, r) => sum + Number(r.count), 0)

    const lowPct = totalDeparted > 0
      ? Math.round((lowEngagementDepartures / totalDeparted) * 100)
      : 0

    let correlationInsight = 'Not enough departure data to identify patterns.'
    if (totalDeparted >= 5) {
      correlationInsight = `${lowPct}% of departures had engagement scores below 60 (cooling or lower) before leaving.`
    }

    return {
      departedByTier,
      avgScoreBeforeDeparture: Number(departedAvgRow?.avgScore ?? 0),
      avgScoreActiveMember: Number(activeAvgRow?.avgScore ?? 0),
      correlationInsight,
    }
  })

// ── Engagement Risk Summary (Dashboard) ──────────────────────────────

export const getEngagementRiskSummary = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

    const [atRiskRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
          sql`${workspaceMembers.lastEngagementTier} IN ('at_risk', 'disengaged')`,
        ),
      )

    const twoWeeksAgo = new Date()
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14)

    const [decliningRow] = await db
      .select({ count: sql<number>`count(distinct ${memberActivitySnapshots.memberId})::int` })
      .from(memberActivitySnapshots)
      .where(
        and(
          eq(memberActivitySnapshots.workspaceId, workspace.id),
          sql`${memberActivitySnapshots.declineFlag} IS NOT NULL`,
          gte(memberActivitySnapshots.weekStart, twoWeeksAgo.toISOString().split('T')[0]!),
        ),
      )

    return {
      atRiskCount: atRiskRow?.count ?? 0,
      decliningCount: decliningRow?.count ?? 0,
    }
  })

// ── Awards Analytics ────────────────────────────────────────────────────

export const getAwardsAnalytics = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const wid = workspace.id
    const cutoff = getDateCutoff(data.dateRange)

    const dateCond = cutoff ? sql`AND ${awardNominations.createdAt} >= ${cutoff}` : sql``
    const cycleDateCond = cutoff ? sql`AND ${awardProgramCycles.createdAt} >= ${cutoff}` : sql``

    const [programs, nominations, votes, winners] = await Promise.all([
      db
        .select({
          total: count(),
          active: sql<number>`count(*) filter (where ${awardPrograms.status} = 'active')`.as('active'),
          completed: sql<number>`count(*) filter (where ${awardPrograms.status} = 'archived')`.as('completed'),
        })
        .from(awardPrograms)
        .where(eq(awardPrograms.workspaceId, wid)),
      db.execute(sql`
        SELECT count(*)::int as total
        FROM ${awardNominations} an
        JOIN ${awardProgramCycles} ac ON ac.id = an."cycle_id"
        JOIN ${awardPrograms} ap ON ap.id = ac."program_id"
        WHERE ap."workspace_id" = ${wid} ${dateCond}
      `),
      db.execute(sql`
        SELECT count(*)::int as total, count(distinct anv."voter_member_id")::int as unique_voters
        FROM ${awardNominationVotes} anv
        JOIN ${awardNominations} an ON an.id = anv."nomination_id"
        JOIN ${awardProgramCycles} ac ON ac.id = an."cycle_id"
        JOIN ${awardPrograms} ap ON ap.id = ac."program_id"
        WHERE ap."workspace_id" = ${wid} ${dateCond}
      `),
      db.execute(sql`
        SELECT count(*)::int as total
        FROM ${awardProgramCycles} ac
        JOIN ${awardPrograms} ap ON ap.id = ac."program_id"
        WHERE ap."workspace_id" = ${wid} AND ac."winner_id" IS NOT NULL ${cycleDateCond}
      `),
    ])

    const totalNominations = (nominations.rows[0] as { total: number })?.total ?? 0
    const totalVotes = (votes.rows[0] as { total: number })?.total ?? 0
    const totalWinners = (winners.rows[0] as { total: number })?.total ?? 0
    const winRate = totalNominations > 0 ? Math.round((totalWinners / totalNominations) * 100) : 0

    // Top 5 programs by nomination count
    const topPrograms = await db.execute(sql`
      SELECT ap.name, ap.emoji, count(an.id)::int as nomination_count
      FROM ${awardPrograms} ap
      JOIN ${awardProgramCycles} ac ON ac."program_id" = ap.id
      JOIN ${awardNominations} an ON an."cycle_id" = ac.id
      WHERE ap."workspace_id" = ${wid} ${dateCond}
      GROUP BY ap.id, ap.name, ap.emoji
      ORDER BY nomination_count DESC
      LIMIT 5
    `)

    // Top 5 most nominated members
    const topNominated = await db.execute(sql`
      SELECT u.name, u.image, count(an.id)::int as nomination_count
      FROM ${awardNominations} an
      JOIN ${awardProgramCycles} ac ON ac.id = an."cycle_id"
      JOIN ${awardPrograms} ap ON ap.id = ac."program_id"
      JOIN ${workspaceMembers} wm ON wm.id = an."nominee_member_id"
      JOIN ${users} u ON u.id = wm."user_id"
      WHERE ap."workspace_id" = ${wid} ${dateCond}
      GROUP BY u.id, u.name, u.image
      ORDER BY nomination_count DESC
      LIMIT 5
    `)

    // Top 5 most winning members
    const topWinners = await db.execute(sql`
      SELECT u.name, u.image, count(ac.id)::int as win_count
      FROM ${awardProgramCycles} ac
      JOIN ${awardPrograms} ap ON ap.id = ac."program_id"
      JOIN ${workspaceMembers} wm ON wm.id = ac."winner_id"
      JOIN ${users} u ON u.id = wm."user_id"
      WHERE ap."workspace_id" = ${wid} AND ac."winner_id" IS NOT NULL ${cycleDateCond}
      GROUP BY u.id, u.name, u.image
      ORDER BY win_count DESC
      LIMIT 5
    `)

    return {
      totalPrograms: programs[0]?.total ?? 0,
      activePrograms: programs[0]?.active ?? 0,
      completedPrograms: programs[0]?.completed ?? 0,
      totalNominations,
      totalVotes,
      totalWinners,
      winRate,
      topPrograms: (topPrograms.rows as Array<{ name: string; emoji: string | null; nomination_count: number }>),
      topNominated: (topNominated.rows as Array<{ name: string; image: string | null; nomination_count: number }>),
      topWinners: (topWinners.rows as Array<{ name: string; image: string | null; win_count: number }>),
    }
  })

// ── Badge Analytics ─────────────────────────────────────────────────────

export const getBadgeAnalytics = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const wid = workspace.id
    const cutoff = getDateCutoff(data.dateRange)
    const dateCond = cutoff ? sql`AND mb."earned_at" >= ${cutoff}` : sql``

    const [totalEarned, totalMembers] = await Promise.all([
      db.execute(sql`
        SELECT count(*)::int as total
        FROM ${memberBadges} mb
        JOIN ${badgeDefinitions} bd ON bd.id = mb."badge_definition_id"
        WHERE bd."workspace_id" = ${wid} ${dateCond}
      `),
      db
        .select({ cnt: count() })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.workspaceId, wid)),
    ])

    const total = (totalEarned.rows[0] as { total: number })?.total ?? 0
    const memberCount = totalMembers[0]?.cnt ?? 1
    const monthsDivisor = cutoff
      ? Math.max(1, Math.ceil((Date.now() - cutoff.getTime()) / (1000 * 60 * 60 * 24 * 30)))
      : 12
    const earnRate = Number((total / memberCount / monthsDivisor).toFixed(2))

    // Most common badges (top 10)
    const mostCommon = await db.execute(sql`
      SELECT bd.name, bd.emoji, count(mb.id)::int as earn_count
      FROM ${memberBadges} mb
      JOIN ${badgeDefinitions} bd ON bd.id = mb."badge_definition_id"
      WHERE bd."workspace_id" = ${wid} ${dateCond}
      GROUP BY bd.id, bd.name, bd.emoji
      ORDER BY earn_count DESC
      LIMIT 10
    `)

    // Least earned badges (bottom 5 — active badges with lowest earn count)
    const leastEarned = await db.execute(sql`
      SELECT bd.name, bd.emoji, coalesce(sub.earn_count, 0)::int as earn_count
      FROM ${badgeDefinitions} bd
      LEFT JOIN (
        SELECT mb."badge_definition_id", count(*)::int as earn_count
        FROM ${memberBadges} mb
        JOIN ${badgeDefinitions} bd2 ON bd2.id = mb."badge_definition_id"
        WHERE bd2."workspace_id" = ${wid} ${dateCond}
        GROUP BY mb."badge_definition_id"
      ) sub ON sub."badge_definition_id" = bd.id
      WHERE bd."workspace_id" = ${wid} AND bd."is_active" = true
      ORDER BY earn_count ASC
      LIMIT 5
    `)

    // Badges by department
    const byDepartment = await db.execute(sql`
      SELECT wm.department, count(mb.id)::int as badge_count
      FROM ${memberBadges} mb
      JOIN ${badgeDefinitions} bd ON bd.id = mb."badge_definition_id"
      JOIN ${workspaceMembers} wm ON wm.id = mb."member_id"
      WHERE bd."workspace_id" = ${wid} AND wm.department IS NOT NULL ${dateCond}
      GROUP BY wm.department
      ORDER BY badge_count DESC
    `)

    // Recent earners (last 10)
    const recentEarners = await db.execute(sql`
      SELECT u.name, u.image, bd.name as badge_name, bd.emoji as badge_emoji, mb."earned_at"
      FROM ${memberBadges} mb
      JOIN ${badgeDefinitions} bd ON bd.id = mb."badge_definition_id"
      JOIN ${workspaceMembers} wm ON wm.id = mb."member_id"
      JOIN ${users} u ON u.id = wm."user_id"
      WHERE bd."workspace_id" = ${wid}
      ORDER BY mb."earned_at" DESC
      LIMIT 10
    `)

    return {
      totalEarned: total,
      earnRate,
      mostCommon: mostCommon.rows as Array<{ name: string; emoji: string | null; earn_count: number }>,
      leastEarned: leastEarned.rows as Array<{ name: string; emoji: string | null; earn_count: number }>,
      byDepartment: byDepartment.rows as Array<{ department: string; badge_count: number }>,
      recentEarners: recentEarners.rows as Array<{ name: string; image: string | null; badge_name: string; badge_emoji: string | null; earnedAt: string }>,
    }
  })

// ── Engagement Breakdown ────────────────────────────────────────────────

export const getEngagementBreakdown = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const wid = workspace.id
    const cutoff = getDateCutoff(data.dateRange)
    const filteredUserIds = await resolveFilteredUserIds(wid, data.departmentId, data.teamId)

    const userFilter = filteredUserIds?.length
      ? sql`AND nr."user_id" IN (${sql.join(filteredUserIds.map((id) => sql`${id}`), sql`, `)})`
      : filteredUserIds && filteredUserIds.length === 0
        ? sql`AND false`
        : sql``

    const userFilterComments = filteredUserIds?.length
      ? sql`AND nresp."user_id" IN (${sql.join(filteredUserIds.map((id) => sql`${id}`), sql`, `)})`
      : filteredUserIds && filteredUserIds.length === 0
        ? sql`AND false`
        : sql``

    const dateCond = cutoff ? sql`AND nr."created_at" >= ${cutoff}` : sql``
    const dateCondComments = cutoff ? sql`AND nresp."created_at" >= ${cutoff}` : sql``
    const dateCondVotes = cutoff ? sql`AND rv."created_at" >= ${cutoff}` : sql``

    const voteUserFilter = filteredUserIds?.length
      ? sql`AND wm."user_id" IN (${sql.join(filteredUserIds.map((id) => sql`${id}`), sql`, `)})`
      : filteredUserIds && filteredUserIds.length === 0
        ? sql`AND false`
        : sql``

    const [reactions, comments, boosts, votesRow] = await Promise.all([
      db.execute(sql`
        SELECT count(*)::int as total, count(distinct nr."user_id")::int as unique_users
        FROM ${nodReactions} nr
        JOIN ${nods} n ON n.id = nr."nod_id"
        WHERE n."workspace_id" = ${wid} AND n.status = 'published' AND n."deleted_at" IS NULL
        ${dateCond} ${userFilter}
      `),
      db.execute(sql`
        SELECT count(*)::int as total, count(distinct nresp."user_id")::int as unique_users
        FROM ${nodResponses} nresp
        JOIN ${nods} n ON n.id = nresp."nod_id"
        WHERE n."workspace_id" = ${wid} AND n.status = 'published' AND n."deleted_at" IS NULL
        ${dateCondComments} ${userFilterComments}
      `),
      db.execute(sql`
        SELECT count(*)::int as total, coalesce(sum(rv."points_awarded"), 0)::int as total_points
        FROM ${recognitionVotes} rv
        WHERE rv."workspace_id" = ${wid} ${dateCondVotes}
      `),
      db.execute(sql`
        SELECT count(*)::int as total, count(distinct rv."voter_member_id")::int as unique_voters
        FROM ${recognitionVotes} rv
        JOIN ${workspaceMembers} wm ON wm.id = rv."voter_member_id"
        WHERE rv."workspace_id" = ${wid} ${dateCondVotes} ${voteUserFilter}
      `),
    ])

    const totalReactions = (reactions.rows[0] as { total: number; unique_users: number })
    const totalComments = (comments.rows[0] as { total: number; unique_users: number })
    const totalBoosts = (boosts.rows[0] as { total: number; total_points: number })
    const totalVotesData = (votesRow.rows[0] as { total: number; unique_voters: number })

    // Published nod count for per-nod averages
    const conditions = publishedNodConditions(wid, cutoff)
    const senderFilter = senderIdFilter(filteredUserIds)
    if (senderFilter) conditions.push(senderFilter)
    const [nodCount] = await db.select({ cnt: count() }).from(nods).where(and(...conditions))
    const nodTotal = nodCount?.cnt ?? 1

    // Weekly engagement by type (last 8 weeks)
    const eightWeeksAgo = new Date()
    eightWeeksAgo.setDate(eightWeeksAgo.getDate() - 56)

    const weeklyEngagement = await db.execute(sql`
      WITH weeks AS (
        SELECT generate_series(
          date_trunc('week', ${eightWeeksAgo}::timestamp),
          date_trunc('week', now()),
          '1 week'::interval
        ) AS week_start
      ),
      reaction_weeks AS (
        SELECT date_trunc('week', nr."created_at") AS week_start, count(*)::int AS cnt
        FROM ${nodReactions} nr
        JOIN ${nods} n ON n.id = nr."nod_id"
        WHERE n."workspace_id" = ${wid} AND n.status = 'published' AND n."deleted_at" IS NULL
          AND nr."created_at" >= ${eightWeeksAgo}
        GROUP BY 1
      ),
      comment_weeks AS (
        SELECT date_trunc('week', nresp."created_at") AS week_start, count(*)::int AS cnt
        FROM ${nodResponses} nresp
        JOIN ${nods} n ON n.id = nresp."nod_id"
        WHERE n."workspace_id" = ${wid} AND n.status = 'published' AND n."deleted_at" IS NULL
          AND nresp."created_at" >= ${eightWeeksAgo}
        GROUP BY 1
      ),
      boost_weeks AS (
        SELECT date_trunc('week', rv."created_at") AS week_start, count(*)::int AS cnt
        FROM ${recognitionVotes} rv
        WHERE rv."workspace_id" = ${wid} AND rv."created_at" >= ${eightWeeksAgo}
        GROUP BY 1
      )
      SELECT
        w.week_start,
        coalesce(r.cnt, 0)::int AS reactions,
        coalesce(c.cnt, 0)::int AS comments,
        coalesce(b.cnt, 0)::int AS boosts
      FROM weeks w
      LEFT JOIN reaction_weeks r ON r.week_start = w.week_start
      LEFT JOIN comment_weeks c ON c.week_start = w.week_start
      LEFT JOIN boost_weeks b ON b.week_start = w.week_start
      ORDER BY w.week_start
    `)

    return {
      totalReactions: totalReactions?.total ?? 0,
      uniqueReactors: totalReactions?.unique_users ?? 0,
      totalComments: totalComments?.total ?? 0,
      uniqueCommenters: totalComments?.unique_users ?? 0,
      totalBoosts: totalBoosts?.total ?? 0,
      boostPointsTotal: totalBoosts?.total_points ?? 0,
      totalVotes: totalVotesData?.total ?? 0,
      uniqueVoters: totalVotesData?.unique_voters ?? 0,
      reactionsPerNod: Number((totalReactions?.total / nodTotal).toFixed(1)),
      commentsPerNod: Number((totalComments?.total / nodTotal).toFixed(1)),
      boostsPerNod: Number((totalBoosts?.total / nodTotal).toFixed(1)),
      weeklyEngagement: weeklyEngagement.rows as Array<{
        week_start: string
        reactions: number
        comments: number
        boosts: number
      }>,
    }
  })

// ── Points Timeline ─────────────────────────────────────────────────────

export const getPointsTimeline = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const wid = workspace.id
    const cutoff = getDateCutoff(data.dateRange)

    const useMonthly = data.dateRange === 'year' || data.dateRange === 'all'
    const truncFn = useMonthly ? 'month' : 'week'

    const dateCond = cutoff ? sql`AND pt."created_at" >= ${cutoff}` : sql``

    const timeline = await db.execute(sql`
      SELECT
        date_trunc(${truncFn}, pt."created_at") AS period_start,
        coalesce(sum(pt.points) filter (where pt.type = 'allowance_grant'), 0)::int AS points_issued,
        coalesce(sum(pt.points) filter (where pt.type IN ('given', 'vote_given', 'highlight_given')), 0)::int AS points_given,
        coalesce(sum(pt.points) filter (where pt.type = 'redeemed'), 0)::int AS points_redeemed,
        coalesce(sum(pt.points), 0)::int AS net_change
      FROM ${pointsTransactions} pt
      WHERE pt."workspace_id" = ${wid} ${dateCond}
      GROUP BY 1
      ORDER BY 1
    `)

    return {
      granularity: useMonthly ? 'monthly' as const : 'weekly' as const,
      data: timeline.rows as Array<{
        period_start: string
        points_issued: number
        points_given: number
        points_redeemed: number
        net_change: number
      }>,
    }
  })

// ── Turnover Benchmarks (6.2) ────────────────────────────────────────────

export const getTurnoverBenchmarks = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

    const [currentQRow, prevQRow, currentEngRow, prevEngRow] = await Promise.all([
      db.execute<{ departures: number; headcount: number }>(sql`
        SELECT
          (SELECT count(*)::int FROM ${memberDepartures}
            WHERE workspace_id = ${workspace.id}
            AND departure_date >= (current_date - interval '3 months')::date) AS departures,
          (SELECT count(*)::int FROM ${workspaceMembers}
            WHERE workspace_id = ${workspace.id} AND status = 'active') AS headcount
      `).then((r) => r.rows[0]),

      db.execute<{ departures: number; headcount: number }>(sql`
        SELECT
          (SELECT count(*)::int FROM ${memberDepartures}
            WHERE workspace_id = ${workspace.id}
            AND departure_date >= (current_date - interval '6 months')::date
            AND departure_date < (current_date - interval '3 months')::date) AS departures,
          (SELECT count(*)::int FROM ${workspaceMembers}
            WHERE workspace_id = ${workspace.id} AND status = 'active') AS headcount
      `).then((r) => r.rows[0]),

      db
        .select({ avgScore: sql<number>`coalesce(round(avg(${workspaceMembers.lastEngagementScore}::numeric), 1), 0)` })
        .from(workspaceMembers)
        .where(and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
          sql`${workspaceMembers.lastEngagementScore} IS NOT NULL`,
        ))
        .then((r) => r[0]),

      db.execute<{ avg_score: number }>(sql`
        SELECT coalesce(round(avg(mas.engagement_score::numeric), 1), 0) AS avg_score
        FROM ${memberActivitySnapshots} mas
        WHERE mas.workspace_id = ${workspace.id}
          AND mas.week_start >= (current_date - interval '6 months')::date
          AND mas.week_start < (current_date - interval '3 months')::date
      `).then((r) => r.rows[0]),
    ])

    const currentDepartures = currentQRow?.departures ?? 0
    const prevDepartures = prevQRow?.departures ?? 0
    const headcount = currentQRow?.headcount ?? 1
    const currentRate = headcount > 0 ? Math.round((currentDepartures / headcount) * 1000) / 10 : 0
    const prevRate = headcount > 0 ? Math.round((prevDepartures / headcount) * 1000) / 10 : 0
    const currentAvgScore = Number(currentEngRow?.avgScore ?? 0)
    const prevAvgScore = Number(prevEngRow?.avg_score ?? 0)

    return {
      currentQuarterRate: currentRate,
      previousQuarterRate: prevRate,
      turnoverRateDelta: Math.round((currentRate - prevRate) * 10) / 10,
      currentAvgEngagement: currentAvgScore,
      previousAvgEngagement: prevAvgScore,
      engagementDelta: Math.round((currentAvgScore - prevAvgScore) * 10) / 10,
      currentDepartures,
      previousDepartures: prevDepartures,
      departureDelta: currentDepartures - prevDepartures,
    }
  })

// ── Predictive Risk Scores (6.3) ─────────────────────────────────────────

export const getPredictiveRiskScores = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

    const [totalDepartedRow, tierRows, avgDaysRows] = await Promise.all([
      db
        .select({ count: count() })
        .from(memberDepartures)
        .where(eq(memberDepartures.workspaceId, workspace.id))
        .then((r) => r[0]),

      db
        .select({
          tier: memberDepartures.lastEngagementTier,
          count: count(),
        })
        .from(memberDepartures)
        .where(eq(memberDepartures.workspaceId, workspace.id))
        .groupBy(memberDepartures.lastEngagementTier),

      db.execute<{ tier: string; avg_tenure: number }>(sql`
        SELECT
          last_engagement_tier AS tier,
          coalesce(round(avg(tenure_months), 1), 0) AS avg_tenure
        FROM ${memberDepartures}
        WHERE workspace_id = ${workspace.id}
          AND last_engagement_tier IS NOT NULL
        GROUP BY last_engagement_tier
      `).then((r) => r.rows),
    ])

    const totalDeparted = Number(totalDepartedRow?.count ?? 0)
    const hasSufficientData = totalDeparted >= 20

    const tiers = ['thriving', 'healthy', 'cooling', 'at_risk', 'disengaged'] as const
    const tierCountMap = new Map(tierRows.map((t) => [t.tier as string, Number(t.count)]))
    const tierTenureMap = new Map(avgDaysRows.map((t) => [t.tier, Number(t.avg_tenure)]))

    const [activeCounts] = await Promise.all([
      db.execute<{ tier: string; cnt: number }>(sql`
        SELECT last_engagement_tier AS tier, count(*)::int AS cnt
        FROM ${workspaceMembers}
        WHERE workspace_id = ${workspace.id} AND status = 'active' AND last_engagement_tier IS NOT NULL
        GROUP BY last_engagement_tier
      `).then((r) => r.rows),
    ])

    const activeCountMap = new Map(activeCounts.map((r) => [r.tier, Number(r.cnt)]))

    const predictions = tiers.map((tier) => {
      const departed = tierCountMap.get(tier) ?? 0
      const active = activeCountMap.get(tier) ?? 0
      const total = departed + active
      const probability = hasSufficientData && total > 0
        ? Math.round((departed / total) * 100)
        : null
      const avgTenureAtDeparture = tierTenureMap.get(tier) ?? null

      return {
        tier,
        departedCount: departed,
        activeCount: active,
        departureProbability: probability,
        avgTenureAtDeparture,
      }
    })

    return {
      hasSufficientData,
      totalDepartures: totalDeparted,
      predictions,
    }
  })

// ── Attrition Correlation Report (6.5) ───────────────────────────────────

export const getAttritionCorrelationReport = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const departureConditions = [eq(memberDepartures.workspaceId, workspace.id)]
    if (cutoff) departureConditions.push(gte(memberDepartures.departureDate, cutoff.toISOString().split('T')[0]!))
    if (data.departmentId) departureConditions.push(eq(memberDepartures.departmentId, data.departmentId))

    const [departedMembers, deptCorrelation, recognitionGap] = await Promise.all([
      db.execute<{
        member_id: string
        departure_type: string
        departure_date: string
        tenure_months: number
        department_name: string | null
        last_tier: string | null
        last_nod_sent: string | null
        last_nod_received: string | null
        nods_sent_lifetime: number
        nods_received_lifetime: number
      }>(sql`
        SELECT
          md.member_id,
          md.departure_type,
          md.departure_date,
          coalesce(md.tenure_months, 0) AS tenure_months,
          md.department_name,
          md.last_engagement_tier AS last_tier,
          (SELECT max(n.published_at)::text FROM ${nods} n
            WHERE n.sender_id = md.user_id AND n.workspace_id = ${workspace.id}
            AND n.status = 'published') AS last_nod_sent,
          (SELECT max(n2.published_at)::text FROM ${nodRecipients} nr
            INNER JOIN ${nods} n2 ON n2.id = nr.nod_id
            WHERE nr.recipient_user_id = md.user_id AND n2.workspace_id = ${workspace.id}
            AND n2.status = 'published') AS last_nod_received,
          (SELECT count(*)::int FROM ${nods} n3
            WHERE n3.sender_id = md.user_id AND n3.workspace_id = ${workspace.id}
            AND n3.status = 'published') AS nods_sent_lifetime,
          (SELECT count(*)::int FROM ${nodRecipients} nr2
            INNER JOIN ${nods} n4 ON n4.id = nr2.nod_id
            WHERE nr2.claimed_by_user_id = md.user_id AND n4.workspace_id = ${workspace.id}
            AND n4.status = 'published') AS nods_received_lifetime
        FROM ${memberDepartures} md
        WHERE md.workspace_id = ${workspace.id}
          ${cutoff ? sql`AND md.departure_date >= ${cutoff.toISOString().split('T')[0]!}` : sql``}
          ${data.departmentId ? sql`AND md.department_id = ${data.departmentId}` : sql``}
        ORDER BY md.departure_date DESC
        LIMIT 100
      `).then((r) => r.rows),

      db.execute<{
        department_name: string
        headcount: number
        departures: number
        avg_nods_sent: number
        avg_nods_received: number
      }>(sql`
        SELECT
          d.name AS department_name,
          (SELECT count(*)::int FROM ${workspaceMembers} wm
            WHERE wm.workspace_id = ${workspace.id} AND wm.department_id = d.id AND wm.status = 'active') AS headcount,
          (SELECT count(*)::int FROM ${memberDepartures} md
            WHERE md.workspace_id = ${workspace.id} AND md.department_id = d.id
            ${cutoff ? sql`AND md.departure_date >= ${cutoff.toISOString().split('T')[0]!}` : sql``}) AS departures,
          coalesce((SELECT round(avg(sub.cnt), 1) FROM (
            SELECT count(*)::int AS cnt FROM ${nods} n
            INNER JOIN ${workspaceMembers} wm2 ON wm2.user_id = n.sender_id AND wm2.workspace_id = ${workspace.id}
            WHERE n.workspace_id = ${workspace.id} AND n.status = 'published' AND wm2.department_id = d.id
            GROUP BY n.sender_id
          ) sub), 0) AS avg_nods_sent,
          coalesce((SELECT round(avg(sub2.cnt), 1) FROM (
            SELECT count(*)::int AS cnt FROM ${nodRecipients} nr
            INNER JOIN ${nods} n5 ON n5.id = nr.nod_id
            INNER JOIN ${workspaceMembers} wm3 ON wm3.user_id = nr.recipient_user_id AND wm3.workspace_id = ${workspace.id}
            WHERE n5.workspace_id = ${workspace.id} AND n5.status = 'published' AND wm3.department_id = d.id
            GROUP BY nr.recipient_user_id
          ) sub2), 0) AS avg_nods_received
        FROM ${departments} d
        WHERE d.workspace_id = ${workspace.id}
        ORDER BY departures DESC
      `).then((r) => r.rows),

      db.execute<{ avg_gap_days: number; max_gap_days: number; count: number }>(sql`
        SELECT
          coalesce(round(avg(
            CASE WHEN last_activity IS NOT NULL
              THEN extract(day FROM md.departure_date::timestamp - last_activity)
              ELSE NULL END
          ), 0), 0)::int AS avg_gap_days,
          coalesce(max(
            CASE WHEN last_activity IS NOT NULL
              THEN extract(day FROM md.departure_date::timestamp - last_activity)::int
              ELSE NULL END
          ), 0) AS max_gap_days,
          count(*) filter (where last_activity IS NOT NULL)::int AS count
        FROM (
          SELECT md.*,
            greatest(
              (SELECT max(n.published_at) FROM ${nods} n WHERE n.sender_id = md.user_id AND n.workspace_id = ${workspace.id} AND n.status = 'published'),
              (SELECT max(nr.created_at) FROM ${nodReactions} nr INNER JOIN ${nods} n6 ON n6.id = nr.nod_id WHERE nr.user_id = md.user_id AND n6.workspace_id = ${workspace.id})
            ) AS last_activity
          FROM ${memberDepartures} md
          WHERE md.workspace_id = ${workspace.id}
            ${cutoff ? sql`AND md.departure_date >= ${cutoff.toISOString().split('T')[0]!}` : sql``}
        ) md
      `).then((r) => r.rows[0]),
    ])

    return {
      departedMembers: departedMembers.map((m) => ({
        memberId: m.member_id,
        departureType: m.departure_type,
        departureDate: m.departure_date,
        tenureMonths: Number(m.tenure_months),
        departmentName: m.department_name,
        lastTier: m.last_tier,
        lastNodSent: m.last_nod_sent,
        lastNodReceived: m.last_nod_received,
        nodsSentLifetime: Number(m.nods_sent_lifetime),
        nodsReceivedLifetime: Number(m.nods_received_lifetime),
      })),
      departmentCorrelation: deptCorrelation.map((d) => ({
        departmentName: d.department_name,
        headcount: Number(d.headcount),
        departures: Number(d.departures),
        turnoverRate: Number(d.headcount) > 0
          ? Math.round((Number(d.departures) / Number(d.headcount)) * 1000) / 10
          : 0,
        avgNodsSent: Number(d.avg_nods_sent),
        avgNodsReceived: Number(d.avg_nods_received),
      })),
      recognitionGap: {
        avgDaysBetweenLastActivityAndDeparture: Number(recognitionGap?.avg_gap_days ?? 0),
        maxDays: Number(recognitionGap?.max_gap_days ?? 0),
        membersWithData: Number(recognitionGap?.count ?? 0),
      },
    }
  })

// ── Engagement Weights (6.1) ─────────────────────────────────────────────

export const getEngagementWeights = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

    const custom = workspace.engagementWeights as Partial<EngagementWeights> | null
    const weights = custom ? { ...DEFAULT_WEIGHTS, ...custom } : DEFAULT_WEIGHTS

    return { weights, isCustom: !!custom }
  })

const weightSchema = z.object({
  slug: z.string(),
  weights: z.object({
    nodsSent: z.number().min(0).max(1),
    reactionsComments: z.number().min(0).max(1),
    pointsActivity: z.number().min(0).max(1),
    streakHealth: z.number().min(0).max(1),
    milestoneNomination: z.number().min(0).max(1),
    badgeProgression: z.number().min(0).max(1),
    recency: z.number().min(0).max(1),
  }),
})

export const updateEngagementWeights = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => weightSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'workspace.update')

    await db
      .update(workspaces)
      .set({ engagementWeights: data.weights, updatedAt: new Date() })
      .where(eq(workspaces.id, workspace.id))

    return { success: true }
  })

export const resetEngagementWeights = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'workspace.update')

    await db
      .update(workspaces)
      .set({ engagementWeights: null, updatedAt: new Date() })
      .where(eq(workspaces.id, workspace.id))

    return { success: true }
  })

// ── Cross-Department Recognition Flow ──────────────────────────────────

export const getCrossDepartmentFlow = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => dateRangeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const cutoff = getDateCutoff(data.dateRange)

    const cutoffSql = cutoff ? sql`AND n."published_at" >= ${cutoff}` : sql``

    const rows = await db.execute<{
      from_dept_id: string
      from_dept_name: string
      to_dept_id: string
      to_dept_name: string
      nod_count: string
    }>(sql`
      SELECT
        sd.id AS from_dept_id,
        sd.name AS from_dept_name,
        rd.id AS to_dept_id,
        rd.name AS to_dept_name,
        COUNT(DISTINCT n.id)::text AS nod_count
      FROM nods n
      INNER JOIN workspace_members sm ON sm."user_id" = n."sender_id"
        AND sm."workspace_id" = n."workspace_id"
      INNER JOIN nod_recipients nr ON nr."nod_id" = n.id
      INNER JOIN workspace_members rm ON rm."user_id" = nr."recipient_user_id"
        AND rm."workspace_id" = n."workspace_id"
      INNER JOIN departments sd ON sd.id = sm."department_id"
      INNER JOIN departments rd ON rd.id = rm."department_id"
      WHERE n."workspace_id" = ${workspace.id}
        AND n.status = 'published'
        AND n."deleted_at" IS NULL
        ${cutoffSql}
      GROUP BY sd.id, sd.name, rd.id, rd.name
      ORDER BY nod_count DESC
    `)

    const flows = rows.rows.map((r) => ({
      fromId: r.from_dept_id,
      from: r.from_dept_name,
      toId: r.to_dept_id,
      to: r.to_dept_name,
      count: parseInt(r.nod_count, 10),
    }))

    const crossFlows = flows.filter((f) => f.fromId !== f.toId)
    const intraFlows = flows.filter((f) => f.fromId === f.toId)

    const deptCrossCount = new Map<string, number>()
    for (const f of crossFlows) {
      deptCrossCount.set(f.from, (deptCrossCount.get(f.from) ?? 0) + f.count)
      deptCrossCount.set(f.to, (deptCrossCount.get(f.to) ?? 0) + f.count)
    }

    const sortedDepts = [...deptCrossCount.entries()].sort((a, b) => b[1] - a[1])

    const mostConnected = sortedDepts.slice(0, 3).map(([name, count]) => ({ name, count }))
    const mostIsolated = sortedDepts.length > 3
      ? sortedDepts.slice(-3).reverse().map(([name, count]) => ({ name, count }))
      : []

    return {
      flows,
      crossFlows,
      intraFlows,
      mostConnected,
      mostIsolated,
      totalCrossDept: crossFlows.reduce((sum, f) => sum + f.count, 0),
      totalIntraDept: intraFlows.reduce((sum, f) => sum + f.count, 0),
    }
  })

// ── Team Comparison ────────────────────────────────────────────────────

const comparisonSchema = z.object({
  slug: z.string(),
  dateRange: z.enum(['month', 'quarter', 'year', 'all']).optional(),
  mode: z.enum(['departments', 'teams']).optional(),
})

export const getTeamComparison = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => comparisonSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const wid = workspace.id
    const cutoff = getDateCutoff(data.dateRange)
    const mode = data.mode ?? 'departments'

    const cutoffSql = cutoff ? sql`AND n."published_at" >= ${cutoff}` : sql``
    const cutoffReactionSql = cutoff ? sql`AND nr2."created_at" >= ${cutoff}` : sql``
    const cutoffCommentSql = cutoff ? sql`AND nresp."created_at" >= ${cutoff}` : sql``
    const cutoffBoostSql = cutoff ? sql`AND rv."created_at" >= ${cutoff}` : sql``

    if (mode === 'teams') {
      const rows = await db.execute<{
        group_id: string
        group_name: string
        member_count: string
        nods_sent: string
        nods_received: string
        senders: string
        reactions: string
        comments: string
        boosts: string
        total_nods_for_engagement: string
        top_value: string | null
        top_value_emoji: string | null
      }>(sql`
        WITH team_members AS (
          SELECT otm."team_id", wm."user_id", wm.id AS member_id
          FROM org_team_members otm
          INNER JOIN workspace_members wm ON wm.id = otm."member_id"
          WHERE wm."workspace_id" = ${wid}
        ),
        sent AS (
          SELECT tm."team_id", COUNT(DISTINCT n.id)::text AS cnt, COUNT(DISTINCT n."sender_id")::text AS senders
          FROM team_members tm
          INNER JOIN nods n ON n."sender_id" = tm."user_id" AND n."workspace_id" = ${wid}
            AND n.status = 'published' AND n."deleted_at" IS NULL ${cutoffSql}
          GROUP BY tm."team_id"
        ),
        received AS (
          SELECT tm."team_id", COUNT(DISTINCT nr."nod_id")::text AS cnt
          FROM team_members tm
          INNER JOIN nod_recipients nr ON nr."recipient_user_id" = tm."user_id"
          INNER JOIN nods n ON n.id = nr."nod_id" AND n."workspace_id" = ${wid}
            AND n.status = 'published' AND n."deleted_at" IS NULL ${cutoffSql}
          GROUP BY tm."team_id"
        ),
        engagement AS (
          SELECT tm."team_id",
            COUNT(DISTINCT nr2.id)::text AS reactions,
            COUNT(DISTINCT nresp.id)::text AS comments,
            COUNT(DISTINCT rv.id)::text AS boosts,
            COUNT(DISTINCT n.id)::text AS total_nods
          FROM team_members tm
          INNER JOIN nods n ON n."sender_id" = tm."user_id" AND n."workspace_id" = ${wid}
            AND n.status = 'published' AND n."deleted_at" IS NULL ${cutoffSql}
          LEFT JOIN nod_reactions nr2 ON nr2."nod_id" = n.id ${cutoffReactionSql}
          LEFT JOIN nod_responses nresp ON nresp."nod_id" = n.id ${cutoffCommentSql}
          LEFT JOIN recognition_votes rv ON rv."nod_id" = n.id ${cutoffBoostSql}
          GROUP BY tm."team_id"
        ),
        top_vals AS (
          SELECT DISTINCT ON (tm."team_id")
            tm."team_id",
            wv.name AS top_value,
            wv.emoji AS top_value_emoji,
            COUNT(*)::text AS val_count
          FROM team_members tm
          INNER JOIN nods n ON n."sender_id" = tm."user_id" AND n."workspace_id" = ${wid}
            AND n.status = 'published' AND n."deleted_at" IS NULL ${cutoffSql}
          INNER JOIN nod_value_tags nvt ON nvt."nod_id" = n.id
          INNER JOIN workspace_values wv ON wv.id = nvt."workspace_value_id"
          GROUP BY tm."team_id", wv.name, wv.emoji
          ORDER BY tm."team_id", val_count DESC
        )
        SELECT
          ot.id AS group_id,
          ot.name AS group_name,
          (SELECT COUNT(*) FROM team_members WHERE "team_id" = ot.id)::text AS member_count,
          COALESCE(s.cnt, '0') AS nods_sent,
          COALESCE(r.cnt, '0') AS nods_received,
          COALESCE(s.senders, '0') AS senders,
          COALESCE(e.reactions, '0') AS reactions,
          COALESCE(e.comments, '0') AS comments,
          COALESCE(e.boosts, '0') AS boosts,
          COALESCE(e.total_nods, '0') AS total_nods_for_engagement,
          tv.top_value,
          tv.top_value_emoji
        FROM org_teams ot
        LEFT JOIN sent s ON s."team_id" = ot.id
        LEFT JOIN received r ON r."team_id" = ot.id
        LEFT JOIN engagement e ON e."team_id" = ot.id
        LEFT JOIN top_vals tv ON tv."team_id" = ot.id
        WHERE ot."workspace_id" = ${wid}
        ORDER BY COALESCE(s.cnt, '0')::int DESC
      `)

      return buildComparisonResult(rows.rows)
    }

    const rows = await db.execute<{
      group_id: string
      group_name: string
      member_count: string
      nods_sent: string
      nods_received: string
      senders: string
      reactions: string
      comments: string
      boosts: string
      total_nods_for_engagement: string
      top_value: string | null
      top_value_emoji: string | null
    }>(sql`
      WITH dept_members AS (
        SELECT wm."department_id", wm."user_id", wm.id AS member_id
        FROM workspace_members wm
        WHERE wm."workspace_id" = ${wid} AND wm."department_id" IS NOT NULL
      ),
      sent AS (
        SELECT dm."department_id", COUNT(DISTINCT n.id)::text AS cnt, COUNT(DISTINCT n."sender_id")::text AS senders
        FROM dept_members dm
        INNER JOIN nods n ON n."sender_id" = dm."user_id" AND n."workspace_id" = ${wid}
          AND n.status = 'published' AND n."deleted_at" IS NULL ${cutoffSql}
        GROUP BY dm."department_id"
      ),
      received AS (
        SELECT dm."department_id", COUNT(DISTINCT nr."nod_id")::text AS cnt
        FROM dept_members dm
        INNER JOIN nod_recipients nr ON nr."recipient_user_id" = dm."user_id"
        INNER JOIN nods n ON n.id = nr."nod_id" AND n."workspace_id" = ${wid}
          AND n.status = 'published' AND n."deleted_at" IS NULL ${cutoffSql}
        GROUP BY dm."department_id"
      ),
      engagement AS (
        SELECT dm."department_id",
          COUNT(DISTINCT nr2.id)::text AS reactions,
          COUNT(DISTINCT nresp.id)::text AS comments,
          COUNT(DISTINCT rv.id)::text AS boosts,
          COUNT(DISTINCT n.id)::text AS total_nods
        FROM dept_members dm
        INNER JOIN nods n ON n."sender_id" = dm."user_id" AND n."workspace_id" = ${wid}
          AND n.status = 'published' AND n."deleted_at" IS NULL ${cutoffSql}
        LEFT JOIN nod_reactions nr2 ON nr2."nod_id" = n.id ${cutoffReactionSql}
        LEFT JOIN nod_responses nresp ON nresp."nod_id" = n.id ${cutoffCommentSql}
        LEFT JOIN recognition_votes rv ON rv."nod_id" = n.id ${cutoffBoostSql}
        GROUP BY dm."department_id"
      ),
      top_vals AS (
        SELECT DISTINCT ON (dm."department_id")
          dm."department_id",
          wv.name AS top_value,
          wv.emoji AS top_value_emoji,
          COUNT(*)::text AS val_count
        FROM dept_members dm
        INNER JOIN nods n ON n."sender_id" = dm."user_id" AND n."workspace_id" = ${wid}
          AND n.status = 'published' AND n."deleted_at" IS NULL ${cutoffSql}
        INNER JOIN nod_value_tags nvt ON nvt."nod_id" = n.id
        INNER JOIN workspace_values wv ON wv.id = nvt."workspace_value_id"
        GROUP BY dm."department_id", wv.name, wv.emoji
        ORDER BY dm."department_id", val_count DESC
      )
      SELECT
        d.id AS group_id,
        d.name AS group_name,
        (SELECT COUNT(*) FROM dept_members WHERE "department_id" = d.id)::text AS member_count,
        COALESCE(s.cnt, '0') AS nods_sent,
        COALESCE(r.cnt, '0') AS nods_received,
        COALESCE(s.senders, '0') AS senders,
        COALESCE(e.reactions, '0') AS reactions,
        COALESCE(e.comments, '0') AS comments,
        COALESCE(e.boosts, '0') AS boosts,
        COALESCE(e.total_nods, '0') AS total_nods_for_engagement,
        tv.top_value,
        tv.top_value_emoji
      FROM departments d
      LEFT JOIN sent s ON s."department_id" = d.id
      LEFT JOIN received r ON r."department_id" = d.id
      LEFT JOIN engagement e ON e."department_id" = d.id
      LEFT JOIN top_vals tv ON tv."department_id" = d.id
      WHERE d."workspace_id" = ${wid}
      ORDER BY COALESCE(s.cnt, '0')::int DESC
    `)

    return buildComparisonResult(rows.rows)
  })

type ComparisonRow = {
  group_id: string
  group_name: string
  member_count: string
  nods_sent: string
  nods_received: string
  senders: string
  reactions: string
  comments: string
  boosts: string
  total_nods_for_engagement: string
  top_value: string | null
  top_value_emoji: string | null
}

function buildComparisonResult(rows: ComparisonRow[]) {
  const groups = rows.map((r) => {
    const members = parseInt(r.member_count, 10)
    const sent = parseInt(r.nods_sent, 10)
    const received = parseInt(r.nods_received, 10)
    const senders = parseInt(r.senders, 10)
    const reactions = parseInt(r.reactions, 10)
    const comments = parseInt(r.comments, 10)
    const boosts = parseInt(r.boosts, 10)
    const totalNods = parseInt(r.total_nods_for_engagement, 10)
    const participationRate = members > 0 ? Math.round((senders / members) * 100) : 0
    const engagementRate = totalNods > 0
      ? Math.round(((reactions + comments + boosts) / totalNods) * 100) / 100
      : 0

    return {
      id: r.group_id,
      name: r.group_name,
      members,
      nodsSent: sent,
      nodsSentPerMember: members > 0 ? Math.round((sent / members) * 10) / 10 : 0,
      nodsReceived: received,
      nodsReceivedPerMember: members > 0 ? Math.round((received / members) * 10) / 10 : 0,
      participationRate,
      engagementRate,
      topValue: r.top_value,
      topValueEmoji: r.top_value_emoji,
    }
  })

  const totalMembers = groups.reduce((s, g) => s + g.members, 0)
  const totalSent = groups.reduce((s, g) => s + g.nodsSent, 0)
  const totalReceived = groups.reduce((s, g) => s + g.nodsReceived, 0)
  const totalSenders = rows.reduce((s, r) => s + parseInt(r.senders, 10), 0)
  const totalReactions = rows.reduce((s, r) => s + parseInt(r.reactions, 10), 0)
  const totalComments = rows.reduce((s, r) => s + parseInt(r.comments, 10), 0)
  const totalBoosts = rows.reduce((s, r) => s + parseInt(r.boosts, 10), 0)
  const totalNods = rows.reduce((s, r) => s + parseInt(r.total_nods_for_engagement, 10), 0)

  const orgAverage = {
    members: totalMembers,
    nodsSentPerMember: totalMembers > 0 ? Math.round((totalSent / totalMembers) * 10) / 10 : 0,
    nodsReceivedPerMember: totalMembers > 0 ? Math.round((totalReceived / totalMembers) * 10) / 10 : 0,
    participationRate: totalMembers > 0 ? Math.round((totalSenders / totalMembers) * 100) : 0,
    engagementRate: totalNods > 0
      ? Math.round(((totalReactions + totalComments + totalBoosts) / totalNods) * 100) / 100
      : 0,
  }

  return { groups, orgAverage }
}

// ── Manager Effectiveness ─────────────────────────────────────────────

const managerEffectivenessSchema = z.object({
  slug: z.string(),
  managerId: z.uuid().optional(),
})

export const getManagerEffectiveness = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => managerEffectivenessSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')
    const wid = workspace.id

    const managerFilter = data.managerId
      ? sql`AND mgr.id = ${data.managerId}`
      : sql``

    const managers = await db.execute<{
      manager_id: string
      manager_name: string | null
      manager_image: string | null
      direct_reports: number
      report_ids: string
      report_user_ids: string
    }>(sql`
      SELECT
        mgr.id AS manager_id,
        coalesce(u.display_name, u.name) AS manager_name,
        u.image AS manager_image,
        count(*)::int AS direct_reports,
        array_agg(wm.id)::text AS report_ids,
        array_agg(wm.user_id)::text AS report_user_ids
      FROM ${workspaceMembers} wm
      INNER JOIN ${workspaceMembers} mgr ON mgr.id = wm.manager_member_id
      INNER JOIN ${users} u ON u.id = mgr.user_id
      WHERE wm.workspace_id = ${wid}
        AND wm.status = 'active'
        AND wm.manager_member_id IS NOT NULL
        ${managerFilter}
      GROUP BY mgr.id, u.display_name, u.name, u.image
    `)

    if (managers.rows.length === 0) return { managers: [], orgAverage: null }

    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    const sixtyDaysAgo = new Date()
    sixtyDaysAgo.setDate(sixtyDaysAgo.getDate() - 60)

    const results = await Promise.all(
      managers.rows.map(async (mgr) => {
        const reportUserIds = mgr.report_user_ids
          .replace(/[{}]/g, '')
          .split(',')
          .filter(Boolean)

        if (reportUserIds.length === 0) {
          return {
            managerId: mgr.manager_id,
            managerName: mgr.manager_name,
            managerImage: mgr.manager_image,
            directReports: mgr.direct_reports,
            recognitionFrequency: 0,
            teamParticipation: 0,
            teamEngagement: 0,
            recognitionEquity: 0,
            overallScore: 0,
            trend: 0,
          }
        }

        const userIdSql = sql.join(reportUserIds.map((id) => sql`${id}`), sql`, `)

        const [
          [mgrNodsResult],
          [orgAvgResult],
          [teamParticipationResult],
          [teamEngResult],
          equityRows,
          [prevNodsResult],
        ] = await Promise.all([
          // Recognition frequency: how many nods the manager sent TO their reports in last 30d
          db.execute<{ cnt: number }>(sql`
            SELECT count(DISTINCT n.id)::int AS cnt
            FROM ${nods} n
            INNER JOIN ${nodRecipients} nr ON nr.nod_id = n.id
            INNER JOIN ${workspaceMembers} mgr_wm ON mgr_wm.id = ${mgr.manager_id}
            WHERE n.workspace_id = ${wid}
              AND n.sender_id = mgr_wm.user_id
              AND n.status = 'published'
              AND n.deleted_at IS NULL
              AND n.published_at >= ${thirtyDaysAgo}
              AND nr.recipient_user_id IN (${userIdSql})
          `).then((r) => r.rows),

          // Org average: nods sent per manager to their reports in last 30d
          db.execute<{ avg_cnt: number }>(sql`
            WITH mgr_nods AS (
              SELECT mgr2.id AS mgr_id, count(DISTINCT n.id)::int AS cnt
              FROM ${workspaceMembers} wm2
              INNER JOIN ${workspaceMembers} mgr2 ON mgr2.id = wm2.manager_member_id
              INNER JOIN ${nods} n ON n.sender_id = mgr2.user_id
                AND n.workspace_id = ${wid}
                AND n.status = 'published'
                AND n.deleted_at IS NULL
                AND n.published_at >= ${thirtyDaysAgo}
              INNER JOIN ${nodRecipients} nr ON nr.nod_id = n.id AND nr.recipient_user_id = wm2.user_id
              WHERE wm2.workspace_id = ${wid}
                AND wm2.status = 'active'
                AND wm2.manager_member_id IS NOT NULL
              GROUP BY mgr2.id
            )
            SELECT coalesce(round(avg(cnt), 1), 0) AS avg_cnt FROM mgr_nods
          `).then((r) => r.rows),

          // Team participation: % of reports who sent ≥1 nod in last 30d
          db.execute<{ senders: number }>(sql`
            SELECT count(DISTINCT n.sender_id)::int AS senders
            FROM ${nods} n
            WHERE n.workspace_id = ${wid}
              AND n.status = 'published'
              AND n.deleted_at IS NULL
              AND n.published_at >= ${thirtyDaysAgo}
              AND n.sender_id IN (${userIdSql})
          `).then((r) => r.rows),

          // Team engagement: average engagement score of reports
          db.execute<{ avg_score: number }>(sql`
            SELECT coalesce(round(avg(wm.last_engagement_score::numeric), 1), 0) AS avg_score
            FROM ${workspaceMembers} wm
            WHERE wm.workspace_id = ${wid}
              AND wm.status = 'active'
              AND wm.user_id IN (${userIdSql})
              AND wm.last_engagement_score IS NOT NULL
          `).then((r) => r.rows),

          // Recognition equity: nod count per report (for stddev)
          db.execute<{ user_id: string; cnt: number }>(sql`
            SELECT nr.recipient_user_id AS user_id, count(DISTINCT n.id)::int AS cnt
            FROM ${nods} n
            INNER JOIN ${nodRecipients} nr ON nr.nod_id = n.id
            INNER JOIN ${workspaceMembers} mgr_wm ON mgr_wm.id = ${mgr.manager_id}
            WHERE n.workspace_id = ${wid}
              AND n.sender_id = mgr_wm.user_id
              AND n.status = 'published'
              AND n.deleted_at IS NULL
              AND n.published_at >= ${thirtyDaysAgo}
              AND nr.recipient_user_id IN (${userIdSql})
            GROUP BY nr.recipient_user_id
          `).then((r) => r.rows),

          // Previous month nods (for trend)
          db.execute<{ cnt: number }>(sql`
            SELECT count(DISTINCT n.id)::int AS cnt
            FROM ${nods} n
            INNER JOIN ${nodRecipients} nr ON nr.nod_id = n.id
            INNER JOIN ${workspaceMembers} mgr_wm ON mgr_wm.id = ${mgr.manager_id}
            WHERE n.workspace_id = ${wid}
              AND n.sender_id = mgr_wm.user_id
              AND n.status = 'published'
              AND n.deleted_at IS NULL
              AND n.published_at >= ${sixtyDaysAgo}
              AND n.published_at < ${thirtyDaysAgo}
              AND nr.recipient_user_id IN (${userIdSql})
          `).then((r) => r.rows),
        ])

        const mgrNodCount = mgrNodsResult?.cnt ?? 0
        const orgAvgNods = Number(orgAvgResult?.avg_cnt ?? 0)
        const teamSenders = teamParticipationResult?.senders ?? 0
        const teamEngAvg = Number(teamEngResult?.avg_score ?? 0)
        const prevNodCount = prevNodsResult?.cnt ?? 0

        // Recognition frequency score (0-100): ratio vs org average
        const freqRatio = orgAvgNods > 0 ? mgrNodCount / orgAvgNods : mgrNodCount > 0 ? 1.5 : 0
        const recognitionFrequency = Math.min(Math.round(freqRatio * 50), 100)

        // Team participation (0-100)
        const teamParticipation = reportUserIds.length > 0
          ? Math.round((teamSenders / reportUserIds.length) * 100)
          : 0

        // Team engagement (0-100): already on 0-100 scale
        const teamEngagement = Math.round(teamEngAvg)

        // Recognition equity (0-100): lower stddev = more equitable
        const countMap = new Map(equityRows.map((r) => [r.user_id, Number(r.cnt)]))
        const countsPerReport = reportUserIds.map((id) => countMap.get(id) ?? 0)
        const mean = countsPerReport.reduce((s, c) => s + c, 0) / (countsPerReport.length || 1)
        const variance = countsPerReport.reduce((s, c) => s + (c - mean) ** 2, 0) / (countsPerReport.length || 1)
        const stddev = Math.sqrt(variance)
        const recognitionEquity = mean > 0
          ? Math.max(0, Math.round(100 - (stddev / mean) * 50))
          : mgrNodCount === 0 ? 0 : 100

        // Overall effectiveness score
        const overallScore = Math.round(
          recognitionFrequency * 0.25 +
          teamParticipation * 0.25 +
          teamEngagement * 0.30 +
          recognitionEquity * 0.20,
        )

        // Trend vs prior month
        const trend = mgrNodCount - prevNodCount

        return {
          managerId: mgr.manager_id,
          managerName: mgr.manager_name,
          managerImage: mgr.manager_image,
          directReports: mgr.direct_reports,
          recognitionFrequency,
          teamParticipation,
          teamEngagement,
          recognitionEquity,
          overallScore,
          trend,
        }
      }),
    )

    const totalScore = results.reduce((s, r) => s + r.overallScore, 0)
    const orgAvg = results.length > 0 ? Math.round(totalScore / results.length) : 0

    return {
      managers: results.sort((a, b) => b.overallScore - a.overallScore),
      orgAverage: orgAvg,
    }
  })

// ── Value Trends by Department ────────────────────────────────────────

const valueTrendsByDeptSchema = z.object({
  slug: z.string(),
  dateRange: z.enum(['month', 'quarter', 'year', 'all']).optional(),
  departmentId: z.uuid(),
})

export const getValueTrendsByDepartment = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => valueTrendsByDeptSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'analytics.view')

    const rows = await db.execute<{
      week: string
      value_id: string
      value_name: string
      value_emoji: string | null
      value_color: string | null
      count: number
    }>(sql`
      SELECT
        to_char(date_trunc('week', ${nods.publishedAt}), 'YYYY-MM-DD') AS week,
        wv.id AS value_id,
        wv.name AS value_name,
        wv.emoji AS value_emoji,
        wv.color AS value_color,
        count(*)::int AS count
      FROM ${nodValueTags} nvt
      INNER JOIN ${nods} ON ${nods.id} = nvt.nod_id
      INNER JOIN ${workspaceValues} wv ON wv.id = nvt.workspace_value_id
      INNER JOIN ${workspaceMembers} wm
        ON wm.user_id = ${nods.senderId}
        AND wm.workspace_id = ${workspace.id}
      WHERE ${nods.workspaceId} = ${workspace.id}
        AND ${nods.status} = 'published'
        AND ${nods.deletedAt} IS NULL
        AND ${nods.publishedAt} >= now() - interval '12 weeks'
        AND wv.is_active = true
        AND wm.department_id = ${data.departmentId}
      GROUP BY week, wv.id, wv.name, wv.emoji, wv.color
      ORDER BY week ASC
    `)

    const valueMap = new Map<string, { name: string; emoji: string | null; color: string | null }>()
    const weekMap = new Map<string, Record<string, number>>()

    for (const r of rows.rows) {
      if (!valueMap.has(r.value_id)) {
        valueMap.set(r.value_id, { name: r.value_name, emoji: r.value_emoji, color: r.value_color })
      }
      const key = r.week
      if (!weekMap.has(key)) weekMap.set(key, {})
      weekMap.get(key)![r.value_name] = Number(r.count)
    }

    const values = Array.from(valueMap.entries()).map(([id, v]) => ({
      id,
      name: v.name,
      emoji: v.emoji,
      color: v.color,
    }))

    const weeks = Array.from(weekMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, counts]) => {
        const label = new Date(week + 'T00:00:00Z').toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
        })
        const entry: Record<string, string | number> = { week: label }
        for (const v of values) {
          entry[v.name] = counts[v.name] ?? 0
        }
        return entry
      })

    return { weeks, values }
  })
