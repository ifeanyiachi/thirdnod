import { and, eq, gte, sql, desc } from 'drizzle-orm'
import { db } from '../db'
import {
  nods,
  nodReactions,
  nodResponses,
  nodRecipients,
  recognitionVotes,
  streakRecords,
  memberBadges,
  milestoneMessages,
  pointsTransactions,
  awardNominations,
  workspaceMembers,
  memberActivitySnapshots,
  memberDailyMetrics,
} from '../db/schema'

export type EngagementTier = 'thriving' | 'healthy' | 'cooling' | 'at_risk' | 'disengaged'
export type DeclineFlag = 'rapid_decline' | 'sustained_disengagement' | null

export type EngagementResult = {
  engagementScore: number
  engagementTier: EngagementTier
  nodsSent: number
  nodsReceived: number
  reactionsGiven: number
  commentsGiven: number
  pointsGiven: number
  pointsReceived: number
  votesGiven: number
  milestoneContributions: number
  badgesEarned: number
  currentStreak: number
}

export type EngagementWeights = {
  nodsSent: number
  reactionsComments: number
  pointsActivity: number
  streakHealth: number
  milestoneNomination: number
  badgeProgression: number
  recency: number
}

export const DEFAULT_WEIGHTS: EngagementWeights = {
  nodsSent: 0.25,
  reactionsComments: 0.20,
  pointsActivity: 0.15,
  streakHealth: 0.15,
  milestoneNomination: 0.10,
  badgeProgression: 0.10,
  recency: 0.05,
}

function normalizeWeights(w: EngagementWeights): EngagementWeights {
  const sum = Object.values(w).reduce((a, b) => a + b, 0)
  if (sum === 0) return DEFAULT_WEIGHTS
  const factor = 1 / sum
  return {
    nodsSent: w.nodsSent * factor,
    reactionsComments: w.reactionsComments * factor,
    pointsActivity: w.pointsActivity * factor,
    streakHealth: w.streakHealth * factor,
    milestoneNomination: w.milestoneNomination * factor,
    badgeProgression: w.badgeProgression * factor,
    recency: w.recency * factor,
  }
}

function scoreNodsSent(count: number): number {
  if (count >= 3) return 100
  if (count === 2) return 75
  if (count === 1) return 50
  return 0
}

function scoreReactionsComments(count: number): number {
  if (count >= 6) return 100
  if (count >= 3) return 75
  if (count >= 1) return 50
  return 0
}

function scorePointsActivity(hasActivity: boolean): number {
  return hasActivity ? 100 : 0
}

function scoreStreakHealth(currentStreak: number, lastActivityDate: string | null, now: Date): number {
  if (currentStreak > 0 && lastActivityDate) {
    const lastDate = new Date(lastActivityDate + 'T00:00:00Z')
    const daysSince = Math.floor((now.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24))
    if (daysSince <= 7) return 100
    if (daysSince <= 14) return 50
  }
  return 0
}

function scoreMilestoneNomination(hasAny: boolean): number {
  return hasAny ? 100 : 0
}

function scoreBadgeProgression(hasNew: boolean): number {
  return hasNew ? 100 : 0
}

function scoreRecency(lastActivityAt: Date | null, now: Date): number {
  if (!lastActivityAt) return 0
  const daysSince = Math.floor((now.getTime() - lastActivityAt.getTime()) / (1000 * 60 * 60 * 24))
  if (daysSince <= 7) return 100
  if (daysSince <= 14) return 50
  return 0
}

export function getTierFromScore(score: number): EngagementTier {
  if (score >= 80) return 'thriving'
  if (score >= 60) return 'healthy'
  if (score >= 40) return 'cooling'
  if (score >= 20) return 'at_risk'
  return 'disengaged'
}

export async function computeEngagementForMember(
  memberId: string,
  userId: string,
  workspaceId: string,
  now: Date,
  customWeights?: Partial<EngagementWeights> | null,
): Promise<EngagementResult> {
  const thirtyDaysAgo = new Date(now)
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const ninetyDaysAgo = new Date(now)
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90)

  const [
    nodsSentResult,
    nodsReceivedResult,
    reactionsResult,
    commentsResult,
    pointsGivenResult,
    pointsReceivedResult,
    votesResult,
    milestoneResult,
    nominationResult,
    badgesResult,
    streakResult,
    memberRow,
  ] = await Promise.all([
    // Nods sent in last 30 days
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(nods)
      .where(
        and(
          eq(nods.senderId, userId),
          eq(nods.workspaceId, workspaceId),
          eq(nods.status, 'published'),
          gte(nods.publishedAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.count ?? 0),

    // Nods received in last 30 days
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(nodRecipients)
      .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
      .where(
        and(
          eq(nodRecipients.claimedByUserId, userId),
          eq(nods.workspaceId, workspaceId),
          eq(nods.status, 'published'),
          gte(nods.publishedAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.count ?? 0),

    // Reactions given in last 30 days
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(nodReactions)
      .innerJoin(nods, eq(nods.id, nodReactions.nodId))
      .where(
        and(
          eq(nodReactions.userId, userId),
          eq(nods.workspaceId, workspaceId),
          gte(nodReactions.createdAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.count ?? 0),

    // Comments given in last 30 days
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(nodResponses)
      .innerJoin(nods, eq(nods.id, nodResponses.nodId))
      .where(
        and(
          eq(nodResponses.userId, userId),
          eq(nods.workspaceId, workspaceId),
          gte(nodResponses.createdAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.count ?? 0),

    // Points given in last 30 days
    db
      .select({ total: sql<number>`coalesce(sum(abs(${pointsTransactions.points})), 0)::int` })
      .from(pointsTransactions)
      .where(
        and(
          eq(pointsTransactions.memberId, memberId),
          eq(pointsTransactions.workspaceId, workspaceId),
          eq(pointsTransactions.balanceType, 'allowance'),
          eq(pointsTransactions.type, 'given'),
          gte(pointsTransactions.createdAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.total ?? 0),

    // Points received in last 30 days
    db
      .select({ total: sql<number>`coalesce(sum(${pointsTransactions.points}), 0)::int` })
      .from(pointsTransactions)
      .where(
        and(
          eq(pointsTransactions.memberId, memberId),
          eq(pointsTransactions.workspaceId, workspaceId),
          eq(pointsTransactions.balanceType, 'redeemable'),
          eq(pointsTransactions.type, 'received'),
          gte(pointsTransactions.createdAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.total ?? 0),

    // Votes given in last 30 days
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(recognitionVotes)
      .where(
        and(
          eq(recognitionVotes.voterMemberId, memberId),
          eq(recognitionVotes.workspaceId, workspaceId),
          gte(recognitionVotes.createdAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.count ?? 0),

    // Milestone contributions in last 30 days
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(milestoneMessages)
      .where(
        and(
          eq(milestoneMessages.authorMemberId, memberId),
          gte(milestoneMessages.createdAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.count ?? 0),

    // Nominations submitted in last 30 days
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(awardNominations)
      .where(
        and(
          eq(awardNominations.nominatorMemberId, memberId),
          gte(awardNominations.createdAt, thirtyDaysAgo),
        ),
      )
      .then((r) => r[0]?.count ?? 0),

    // Badges earned in last 90 days
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(memberBadges)
      .where(
        and(
          eq(memberBadges.memberId, memberId),
          gte(memberBadges.earnedAt, ninetyDaysAgo),
        ),
      )
      .then((r) => r[0]?.count ?? 0),

    // Current streak
    db
      .select({
        currentStreak: streakRecords.currentStreak,
        lastActivityDate: streakRecords.lastActivityDate,
      })
      .from(streakRecords)
      .where(
        and(
          eq(streakRecords.memberId, memberId),
          eq(streakRecords.streakType, 'weekly_recognition'),
        ),
      )
      .limit(1)
      .then((r) => r[0] ?? null),

    // lastActivityAt from workspace_members
    db
      .select({ lastActivityAt: workspaceMembers.lastActivityAt })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, memberId))
      .limit(1)
      .then((r) => r[0] ?? null),
  ])

  const reactionsComments = reactionsResult + commentsResult
  const hasMilestoneOrNomination = milestoneResult > 0 || nominationResult > 0
  const hasPointsActivity = pointsGivenResult > 0 || pointsReceivedResult > 0
  const hasNewBadge = badgesResult > 0

  const w = customWeights
    ? normalizeWeights({ ...DEFAULT_WEIGHTS, ...customWeights })
    : DEFAULT_WEIGHTS

  const score =
    w.nodsSent * scoreNodsSent(nodsSentResult) +
    w.reactionsComments * scoreReactionsComments(reactionsComments) +
    w.pointsActivity * scorePointsActivity(hasPointsActivity) +
    w.streakHealth * scoreStreakHealth(
      streakResult?.currentStreak ?? 0,
      streakResult?.lastActivityDate ?? null,
      now,
    ) +
    w.milestoneNomination * scoreMilestoneNomination(hasMilestoneOrNomination) +
    w.badgeProgression * scoreBadgeProgression(hasNewBadge) +
    w.recency * scoreRecency(memberRow?.lastActivityAt ?? null, now)

  const roundedScore = Math.round(score * 100) / 100

  return {
    engagementScore: roundedScore,
    engagementTier: getTierFromScore(roundedScore),
    nodsSent: nodsSentResult,
    nodsReceived: nodsReceivedResult,
    reactionsGiven: reactionsResult,
    commentsGiven: commentsResult,
    pointsGiven: pointsGivenResult,
    pointsReceived: pointsReceivedResult,
    votesGiven: votesResult,
    milestoneContributions: milestoneResult,
    badgesEarned: badgesResult,
    currentStreak: streakResult?.currentStreak ?? 0,
  }
}

export type BatchEngagementMember = {
  memberId: string
  userId: string
  workspaceId: string
  lastActivityAt?: Date | null
}

/**
 * Batch equivalent of computeEngagementForMember. The weekly worker uses the
 * daily read model so one workspace requires a small, fixed number of queries
 * instead of one query set per member.
 */
export async function computeEngagementForMembers(
  members: BatchEngagementMember[],
  now: Date,
  customWeights?: Partial<EngagementWeights> | null,
): Promise<Map<string, EngagementResult>> {
  const results = new Map<string, EngagementResult>()
  if (members.length === 0) return results

  const thirtyDaysAgo = new Date(now)
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const ninetyDaysAgo = new Date(now)
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90)
  const memberIds = sql.join(members.map((member) => sql`${member.memberId}`), sql`, `)

  const [metricRows, streakRows] = await Promise.all([
    db
      .select({
        memberId: memberDailyMetrics.memberId,
        nodsSent: sql<number>`coalesce(sum(${memberDailyMetrics.nodsSent}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        nodsReceived: sql<number>`coalesce(sum(${memberDailyMetrics.nodsReceived}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        reactionsGiven: sql<number>`coalesce(sum(${memberDailyMetrics.reactionsGiven}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        commentsGiven: sql<number>`coalesce(sum(${memberDailyMetrics.commentsGiven}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        pointsGiven: sql<number>`coalesce(sum(${memberDailyMetrics.pointsGiven}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        pointsReceived: sql<number>`coalesce(sum(${memberDailyMetrics.pointsReceived}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        votesGiven: sql<number>`coalesce(sum(${memberDailyMetrics.votesGiven}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        milestoneContributions: sql<number>`coalesce(sum(${memberDailyMetrics.milestoneContributions}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        nominationsSubmitted: sql<number>`coalesce(sum(${memberDailyMetrics.nominationsSubmitted}) filter (where ${memberDailyMetrics.metricDate} >= ${thirtyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
        badgesEarned: sql<number>`coalesce(sum(${memberDailyMetrics.badgesEarned}) filter (where ${memberDailyMetrics.metricDate} >= ${ninetyDaysAgo.toISOString().slice(0, 10)}), 0)::int`,
      })
      .from(memberDailyMetrics)
      .where(sql`${memberDailyMetrics.memberId} IN (${memberIds})`)
      .groupBy(memberDailyMetrics.memberId),
    db
      .select({
        memberId: streakRecords.memberId,
        currentStreak: streakRecords.currentStreak,
        lastActivityDate: streakRecords.lastActivityDate,
      })
      .from(streakRecords)
      .where(
        and(
          eq(streakRecords.streakType, 'weekly_recognition'),
          sql`${streakRecords.memberId} IN (${memberIds})`,
        ),
      ),
  ])

  const metricByMember = new Map(metricRows.map((row) => [row.memberId, row]))
  const streakByMember = new Map(streakRows.map((row) => [row.memberId, row]))
  const weights = customWeights
    ? normalizeWeights({ ...DEFAULT_WEIGHTS, ...customWeights })
    : DEFAULT_WEIGHTS

  for (const member of members) {
    const metrics = metricByMember.get(member.memberId)
    const streak = streakByMember.get(member.memberId)
    const nodsSent = Number(metrics?.nodsSent ?? 0)
    const nodsReceived = Number(metrics?.nodsReceived ?? 0)
    const reactionsGiven = Number(metrics?.reactionsGiven ?? 0)
    const commentsGiven = Number(metrics?.commentsGiven ?? 0)
    const pointsGiven = Number(metrics?.pointsGiven ?? 0)
    const pointsReceived = Number(metrics?.pointsReceived ?? 0)
    const votesGiven = Number(metrics?.votesGiven ?? 0)
    const milestoneContributions = Number(metrics?.milestoneContributions ?? 0)
    const nominationsSubmitted = Number(metrics?.nominationsSubmitted ?? 0)
    const badgesEarned = Number(metrics?.badgesEarned ?? 0)
    const currentStreak = Number(streak?.currentStreak ?? 0)
    const score =
      weights.nodsSent * scoreNodsSent(nodsSent) +
      weights.reactionsComments * scoreReactionsComments(reactionsGiven + commentsGiven) +
      weights.pointsActivity * scorePointsActivity(pointsGiven > 0 || pointsReceived > 0) +
      weights.streakHealth * scoreStreakHealth(currentStreak, streak?.lastActivityDate ?? null, now) +
      weights.milestoneNomination * scoreMilestoneNomination(milestoneContributions > 0 || nominationsSubmitted > 0) +
      weights.badgeProgression * scoreBadgeProgression(badgesEarned > 0) +
      weights.recency * scoreRecency(member.lastActivityAt ?? null, now)
    const roundedScore = Math.round(score * 100) / 100

    results.set(member.memberId, {
      engagementScore: roundedScore,
      engagementTier: getTierFromScore(roundedScore),
      nodsSent,
      nodsReceived,
      reactionsGiven,
      commentsGiven,
      pointsGiven,
      pointsReceived,
      votesGiven,
      milestoneContributions,
      badgesEarned,
      currentStreak,
    })
  }

  return results
}

export async function detectDecline(
  memberId: string,
  currentScore: number,
): Promise<DeclineFlag> {
  const fourWeeksAgo = new Date()
  fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28)

  const recentSnapshots = await db
    .select({
      engagementScore: memberActivitySnapshots.engagementScore,
      weekStart: memberActivitySnapshots.weekStart,
    })
    .from(memberActivitySnapshots)
    .where(
      and(
        eq(memberActivitySnapshots.memberId, memberId),
        gte(memberActivitySnapshots.weekStart, fourWeeksAgo.toISOString().split('T')[0]!),
      ),
    )
    .orderBy(desc(memberActivitySnapshots.weekStart))
    .limit(4)

  if (recentSnapshots.length === 0) return null

  // Rapid decline: score dropped ≥20 from 4-week trailing average
  const avgScore =
    recentSnapshots.reduce((sum, s) => sum + Number(s.engagementScore ?? 0), 0) /
    recentSnapshots.length
  if (avgScore - currentScore >= 20) return 'rapid_decline'

  // Sustained disengagement: score ≤30 for 3+ consecutive weeks
  if (recentSnapshots.length >= 2 && currentScore <= 30) {
    const lowWeeks = recentSnapshots.filter((s) => Number(s.engagementScore ?? 0) <= 30).length
    if (lowWeeks >= 2) return 'sustained_disengagement'
  }

  return null
}

export async function detectDeclinesForMembers(
  memberIds: string[],
  scores: Map<string, number>,
  now = new Date(),
): Promise<Map<string, DeclineFlag>> {
  const result = new Map<string, DeclineFlag>()
  if (memberIds.length === 0) return result

  const fourWeeksAgo = new Date(now)
  fourWeeksAgo.setDate(fourWeeksAgo.getDate() - 28)
  const ids = sql.join(memberIds.map((memberId) => sql`${memberId}`), sql`, `)
  const rows = await db
    .select({
      memberId: memberActivitySnapshots.memberId,
      engagementScore: memberActivitySnapshots.engagementScore,
      weekStart: memberActivitySnapshots.weekStart,
    })
    .from(memberActivitySnapshots)
    .where(
      and(
        sql`${memberActivitySnapshots.memberId} IN (${ids})`,
        gte(memberActivitySnapshots.weekStart, fourWeeksAgo.toISOString().split('T')[0]!),
      ),
    )
    .orderBy(desc(memberActivitySnapshots.weekStart))

  const snapshotsByMember = new Map<string, number[]>()
  for (const row of rows) {
    const values = snapshotsByMember.get(row.memberId) ?? []
    if (values.length < 4) values.push(Number(row.engagementScore ?? 0))
    snapshotsByMember.set(row.memberId, values)
  }

  for (const memberId of memberIds) {
    const snapshots = snapshotsByMember.get(memberId) ?? []
    const currentScore = scores.get(memberId) ?? 0
    let flag: DeclineFlag = null
    if (snapshots.length > 0) {
      const average = snapshots.reduce((sum, score) => sum + score, 0) / snapshots.length
      if (average - currentScore >= 20) flag = 'rapid_decline'
      else if (snapshots.length >= 2 && currentScore <= 30 && snapshots.filter((score) => score <= 30).length >= 2) {
        flag = 'sustained_disengagement'
      }
    }
    result.set(memberId, flag)
  }

  return result
}
