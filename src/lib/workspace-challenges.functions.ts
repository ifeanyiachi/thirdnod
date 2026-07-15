import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, asc, sql, count, ne, gte, lt, avg, inArray } from 'drizzle-orm'
import { slugInput } from '@/lib/schemas'
import { db } from './db'
import {
  challenges,
  challengeParticipants,
  challengeProgressLogs,
  challengeTeams,
  challengeTeamMembers,
  workspaceMembers,
  nods,
  nodRecipients,
  users,
} from './db/schema'
import { requireWorkspaceMember, requireWorkspaceAdmin } from './workspace-auth'
import { awardPoints } from './services/points'
import { createNotification } from './notification.functions'
import { generateSlug } from './slug'

// ── createChallenge ──────────────────────────────────────────────────────

const createChallengeSchema = z.object({
  slug: z.string().min(1),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  imageUrl: z.string().url().optional(),
  challengeType: z.enum(['individual', 'team', 'habit']),
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime().optional(),
  isOngoing: z.boolean().default(false),
  goalDescription: z.string().optional(),
  goalMetric: z.string().max(100).optional(),
  goalTarget: z.number().int().positive(),
  trackingMode: z.enum(['self_report', 'admin_verify']).default('self_report'),
  approvalRequired: z.boolean().default(false),
  pointsReward: z.number().int().min(0).default(0),
  participationPoints: z.number().int().min(0).default(0),
  teamWinnerBonusPoints: z.number().int().min(0).default(0),
  badgeDefinitionId: z.uuid().optional(),
  maxParticipants: z.number().int().positive().optional(),
  departmentFilter: z.array(z.string()).optional(),
})

export const createChallenge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createChallengeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceAdmin(data.slug)

    if (data.isOngoing && data.endDate) {
      throw new Error('Ongoing challenges cannot have an end date')
    }
    if (data.endDate && new Date(data.endDate) <= new Date(data.startDate)) {
      throw new Error('End date must be after start date')
    }
    const [created] = await db
      .insert(challenges)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description,
        imageUrl: data.imageUrl,
        challengeType: data.challengeType,
        status: 'draft',
        startDate: new Date(data.startDate),
        endDate: data.endDate ? new Date(data.endDate) : null,
        isOngoing: data.isOngoing,
        goalDescription: data.goalDescription,
        goalMetric: data.goalMetric,
        goalTarget: data.goalTarget,
        trackingMode: data.trackingMode,
        approvalRequired: data.approvalRequired,
        pointsReward: data.pointsReward,
        participationPoints: data.participationPoints,
        teamWinnerBonusPoints: data.teamWinnerBonusPoints,
        badgeDefinitionId: data.badgeDefinitionId,
        maxParticipants: data.maxParticipants,
        departmentFilter: data.departmentFilter,
        createdByMemberId: member.id,
      })
      .returning()

    return created
  })

// ── updateChallenge ──────────────────────────────────────────────────────

const updateChallengeSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  imageUrl: z.string().url().nullable().optional(),
  startDate: z.iso.datetime().optional(),
  endDate: z.iso.datetime().nullable().optional(),
  isOngoing: z.boolean().optional(),
  goalDescription: z.string().optional(),
  goalMetric: z.string().max(100).optional(),
  goalTarget: z.number().int().positive().optional(),
  trackingMode: z.enum(['self_report', 'admin_verify']).optional(),
  approvalRequired: z.boolean().optional(),
  pointsReward: z.number().int().min(0).optional(),
  participationPoints: z.number().int().min(0).optional(),
  teamWinnerBonusPoints: z.number().int().min(0).optional(),
  badgeDefinitionId: z.uuid().nullable().optional(),
  maxParticipants: z.number().int().positive().nullable().optional(),
  departmentFilter: z.array(z.string()).nullable().optional(),
  status: z.enum(['draft', 'active', 'completed', 'archived']).optional(),
})

export const updateChallenge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateChallengeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')

    const [participantCount] = await db
      .select({ count: count() })
      .from(challengeParticipants)
      .where(eq(challengeParticipants.challengeId, data.challengeId))

    const hasParticipants = (participantCount?.count ?? 0) > 0

    const updates: Record<string, unknown> = { updatedAt: new Date() }

    if (data.name !== undefined) updates.name = data.name
    if (data.description !== undefined) updates.description = data.description
    if (data.imageUrl !== undefined) updates.imageUrl = data.imageUrl

    if (!hasParticipants) {
      if (data.startDate !== undefined) updates.startDate = new Date(data.startDate)
      if (data.goalDescription !== undefined) updates.goalDescription = data.goalDescription
      if (data.goalMetric !== undefined) updates.goalMetric = data.goalMetric
      if (data.goalTarget !== undefined) updates.goalTarget = data.goalTarget
      if (data.trackingMode !== undefined) updates.trackingMode = data.trackingMode
      if (data.approvalRequired !== undefined) updates.approvalRequired = data.approvalRequired
      if (data.participationPoints !== undefined) updates.participationPoints = data.participationPoints
      if (data.teamWinnerBonusPoints !== undefined) updates.teamWinnerBonusPoints = data.teamWinnerBonusPoints
      if (data.badgeDefinitionId !== undefined) updates.badgeDefinitionId = data.badgeDefinitionId
      if (data.maxParticipants !== undefined) updates.maxParticipants = data.maxParticipants
      if (data.departmentFilter !== undefined) updates.departmentFilter = data.departmentFilter
      if (data.isOngoing !== undefined) updates.isOngoing = data.isOngoing
    }

    if (data.endDate !== undefined) {
      if (hasParticipants && data.endDate !== null) {
        const newEnd = new Date(data.endDate)
        if (challenge.endDate && newEnd < challenge.endDate) {
          throw new Error('Cannot shorten end date after participants have joined')
        }
      }
      updates.endDate = data.endDate ? new Date(data.endDate) : null
    }

    if (data.pointsReward !== undefined) {
      if (hasParticipants && data.pointsReward < challenge.pointsReward) {
        throw new Error('Cannot reduce points reward after participants have joined')
      }
      updates.pointsReward = data.pointsReward
    }

    if (data.status !== undefined) {
      if (data.status === 'active') {
        const effectiveStart = data.startDate
          ? new Date(data.startDate)
          : challenge.startDate
        const effectiveEnd = data.endDate !== undefined
          ? (data.endDate ? new Date(data.endDate) : null)
          : challenge.endDate
        const effectiveOngoing = data.isOngoing ?? challenge.isOngoing

        if (!effectiveOngoing && effectiveEnd && effectiveEnd <= effectiveStart) {
          throw new Error('End date must be after start date to activate')
        }
      }
      updates.status = data.status
    }

    const [updated] = await db
      .update(challenges)
      .set(updates)
      .where(eq(challenges.id, data.challengeId))
      .returning()

    if (data.status === 'active' && challenge.status !== 'active') {
      notifyEligibleMembers(workspace.id, workspace.slug, updated).catch(() => {})
    }

    return updated
  })

// ── deleteChallenge (archive) ────────────────────────────────────────────

const deleteChallengeSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
})

export const deleteChallenge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteChallengeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')

    if (challenge.status === 'active' && challenge.participationPoints && challenge.participationPoints > 0) {
      const activeParticipants = await db
        .select({ id: challengeParticipants.id, memberId: challengeParticipants.memberId })
        .from(challengeParticipants)
        .where(
          and(
            eq(challengeParticipants.challengeId, data.challengeId),
            eq(challengeParticipants.status, 'active'),
          ),
        )

      for (const p of activeParticipants) {
        await awardPoints({
          workspaceId: workspace.id,
          memberId: p.memberId,
          balanceType: 'redeemable',
          type: 'challenge_participation',
          points: challenge.participationPoints,
          refType: 'challenge',
          refId: data.challengeId,
        })
      }

      await db
        .update(challengeParticipants)
        .set({ status: 'withdrawn' })
        .where(
          and(
            eq(challengeParticipants.challengeId, data.challengeId),
            eq(challengeParticipants.status, 'active'),
          ),
        )
    }

    await db
      .update(challenges)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(eq(challenges.id, data.challengeId))

    return { success: true }
  })

// ── getChallenges ────────────────────────────────────────────────────────

const getChallengesSchema = slugInput.extend({
  status: z.enum(['draft', 'active', 'completed', 'archived']).optional(),
})

export const getChallenges = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getChallengesSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const isAdmin = member.role === 'workspace_admin'

    const participantCountSq = db
      .select({
        challengeId: challengeParticipants.challengeId,
        total: count().as('total'),
      })
      .from(challengeParticipants)
      .groupBy(challengeParticipants.challengeId)
      .as('participant_counts')

    const completedCountSq = db
      .select({
        challengeId: challengeParticipants.challengeId,
        completed: count().as('completed'),
      })
      .from(challengeParticipants)
      .where(eq(challengeParticipants.status, 'completed'))
      .groupBy(challengeParticipants.challengeId)
      .as('completed_counts')

    const conditions = [eq(challenges.workspaceId, workspace.id)]

    if (data.status) {
      conditions.push(eq(challenges.status, data.status))
    } else if (!isAdmin) {
      conditions.push(ne(challenges.status, 'draft'))
    }

    const rows = await db
      .select({
        challenge: challenges,
        totalParticipants: participantCountSq.total,
        completedParticipants: completedCountSq.completed,
      })
      .from(challenges)
      .leftJoin(participantCountSq, eq(participantCountSq.challengeId, challenges.id))
      .leftJoin(completedCountSq, eq(completedCountSq.challengeId, challenges.id))
      .where(and(...conditions))
      .orderBy(
        sql`CASE WHEN ${challenges.status} = 'active' THEN 0 WHEN ${challenges.status} = 'draft' THEN 1 ELSE 2 END`,
        desc(challenges.startDate),
      )

    return rows.map((r) => ({
      ...r.challenge,
      totalParticipants: Number(r.totalParticipants ?? 0),
      completedParticipants: Number(r.completedParticipants ?? 0),
    }))
  })

// ── getChallenge (detail) ────────────────────────────────────────────────

const getChallengeSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
})

export const getChallenge = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getChallengeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')

    if (challenge.status === 'draft' && member.role !== 'workspace_admin') {
      throw new Error('Challenge not found')
    }

    const participants = await db
      .select({
        id: challengeParticipants.id,
        memberId: challengeParticipants.memberId,
        currentProgress: challengeParticipants.currentProgress,
        status: challengeParticipants.status,
        completedAt: challengeParticipants.completedAt,
        joinedAt: challengeParticipants.joinedAt,
        userName: users.name,
        userDisplayName: users.displayName,
        userAvatar: users.image,
      })
      .from(challengeParticipants)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, challengeParticipants.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(challengeParticipants.challengeId, data.challengeId))
      .orderBy(desc(challengeParticipants.currentProgress))

    const myParticipation = participants.find((p) => p.memberId === member.id) ?? null

    let teams: Array<{
      id: string
      teamName: string
      department: string | null
      totalProgress: number
      members: Array<{
        memberId: string
        userName: string | null
        userDisplayName: string | null
        userAvatar: string | null
      }>
    }> = []

    if (challenge.challengeType === 'team') {
      const teamRows = await db
        .select()
        .from(challengeTeams)
        .where(eq(challengeTeams.challengeId, data.challengeId))
        .orderBy(desc(challengeTeams.totalProgress))

      const teamMemberRows = await db
        .select({
          challengeTeamId: challengeTeamMembers.challengeTeamId,
          memberId: challengeTeamMembers.memberId,
          userName: users.name,
          userDisplayName: users.displayName,
          userAvatar: users.image,
        })
        .from(challengeTeamMembers)
        .innerJoin(workspaceMembers, eq(workspaceMembers.id, challengeTeamMembers.memberId))
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(
          sql`${challengeTeamMembers.challengeTeamId} IN (
            SELECT id FROM challenge_teams WHERE challenge_id = ${data.challengeId}
          )`,
        )

      teams = teamRows.map((t) => ({
        id: t.id,
        teamName: t.teamName,
        department: t.department,
        totalProgress: t.totalProgress,
        members: teamMemberRows.filter((m) => m.challengeTeamId === t.id),
      }))
    }

    const [counts] = await db
      .select({
        total: count(),
        completed: sql<number>`count(*) filter (where ${challengeParticipants.status} = 'completed')`,
      })
      .from(challengeParticipants)
      .where(eq(challengeParticipants.challengeId, data.challengeId))

    return {
      ...challenge,
      participants,
      myParticipation,
      teams,
      totalParticipants: Number(counts?.total ?? 0),
      completedParticipants: Number(counts?.completed ?? 0),
    }
  })

// ── joinChallenge ────────────────────────────────────────────────────────

const joinChallengeSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
  challengeTeamId: z.uuid().optional(),
})

export const joinChallenge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => joinChallengeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')
    if (challenge.status !== 'active') throw new Error('Challenge is not active')

    if (challenge.departmentFilter && challenge.departmentFilter.length > 0) {
      if (!member.department || !challenge.departmentFilter.includes(member.department)) {
        throw new Error('You are not eligible for this challenge')
      }
    }

    const [existing] = await db
      .select({ id: challengeParticipants.id })
      .from(challengeParticipants)
      .where(
        and(
          eq(challengeParticipants.challengeId, data.challengeId),
          eq(challengeParticipants.memberId, member.id),
        ),
      )
      .limit(1)

    if (existing) throw new Error('Already participating in this challenge')

    if (challenge.maxParticipants) {
      const [{ currentCount }] = await db
        .select({ currentCount: count() })
        .from(challengeParticipants)
        .where(eq(challengeParticipants.challengeId, data.challengeId))

      if (Number(currentCount) >= challenge.maxParticipants) {
        throw new Error('Challenge is at capacity')
      }
    }

    const [participant] = await db
      .insert(challengeParticipants)
      .values({
        challengeId: data.challengeId,
        memberId: member.id,
        status: 'active',
        currentProgress: 0,
      })
      .returning()

    if (challenge.challengeType === 'team' && data.challengeTeamId) {
      await db.insert(challengeTeamMembers).values({
        challengeTeamId: data.challengeTeamId,
        memberId: member.id,
      })
    }

    return participant
  })

// ── withdrawFromChallenge ────────────────────────────────────────────────

const withdrawSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
})

export const withdrawFromChallenge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => withdrawSchema.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [participant] = await db
      .select()
      .from(challengeParticipants)
      .where(
        and(
          eq(challengeParticipants.challengeId, data.challengeId),
          eq(challengeParticipants.memberId, member.id),
        ),
      )
      .limit(1)

    if (!participant) throw new Error('Not participating in this challenge')
    if (participant.status !== 'active') throw new Error('Cannot withdraw — not actively participating')

    await db
      .update(challengeParticipants)
      .set({ status: 'withdrawn' })
      .where(eq(challengeParticipants.id, participant.id))

    const [challenge] = await db
      .select({ challengeType: challenges.challengeType })
      .from(challenges)
      .where(eq(challenges.id, data.challengeId))
      .limit(1)

    if (challenge?.challengeType === 'team') {
      const [teamMembership] = await db
        .select({ id: challengeTeamMembers.id, challengeTeamId: challengeTeamMembers.challengeTeamId })
        .from(challengeTeamMembers)
        .where(eq(challengeTeamMembers.memberId, member.id))
        .limit(1)

      if (teamMembership) {
        await db
          .delete(challengeTeamMembers)
          .where(eq(challengeTeamMembers.id, teamMembership.id))

        const [progressSum] = await db
          .select({
            total: sql<number>`coalesce(sum(${challengeParticipants.currentProgress}), 0)`,
          })
          .from(challengeParticipants)
          .innerJoin(
            challengeTeamMembers,
            and(
              eq(challengeTeamMembers.memberId, challengeParticipants.memberId),
              eq(challengeTeamMembers.challengeTeamId, teamMembership.challengeTeamId),
            ),
          )
          .where(eq(challengeParticipants.challengeId, data.challengeId))

        await db
          .update(challengeTeams)
          .set({ totalProgress: Number(progressSum?.total ?? 0) })
          .where(eq(challengeTeams.id, teamMembership.challengeTeamId))
      }
    }

    return { success: true }
  })

// ── Completion helper (internal) ─────────────────────────────────────────

async function handleChallengeCompletion(opts: {
  participantId: string
  memberId: string
  userId: string
  userName: string | null
  userDisplayName: string | null
  workspaceId: string
  workspaceSlug: string
  challenge: typeof challenges.$inferSelect
}) {
  const { participantId, memberId, userId, workspaceId, workspaceSlug, challenge } = opts

  await db
    .update(challengeParticipants)
    .set({ status: 'completed', completedAt: new Date() })
    .where(eq(challengeParticipants.id, participantId))

  if (challenge.pointsReward > 0) {
    await awardPoints({
      workspaceId,
      memberId,
      balanceType: 'redeemable',
      type: 'challenge_completion',
      points: challenge.pointsReward,
      refType: 'challenge',
      refId: challenge.id,
    })
  }

  const displayName = opts.userDisplayName ?? opts.userName ?? 'A team member'
  const nodSlug = generateSlug(`challenge-${challenge.name}-${displayName}`)

  const [feedNod] = await db
    .insert(nods)
    .values({
      senderId: userId,
      workspaceId,
      status: 'published',
      postType: 'incentive_completion',
      messageBody: `${displayName} completed the challenge "${challenge.name}"! 🏆`,
      slug: nodSlug,
      metadata: {
        challengeId: challenge.id,
        challengeName: challenge.name,
        challengeType: challenge.challengeType,
        goalTarget: challenge.goalTarget,
        goalMetric: challenge.goalMetric,
        pointsAwarded: challenge.pointsReward,
      },
      publishedAt: sql`now()`,
    })
    .returning()

  await db.insert(nodRecipients).values({
    nodId: feedNod.id,
    recipientName: displayName,
    email: null,
    claimedByUserId: userId,
  })

  await db
    .update(challengeParticipants)
    .set({ feedPostId: feedNod.id })
    .where(eq(challengeParticipants.id, participantId))

  createNotification({
    userId,
    type: 'challenge_completed',
    title: `Challenge completed! 🏆`,
    body: `You completed "${challenge.name}" and earned ${challenge.pointsReward} points.`,
    data: { challengeId: challenge.id, nodId: feedNod.id, workspaceSlug },
  }).catch(() => {})

  return feedNod.id
}

// ── logProgress ──────────────────────────────────────────────────────────

const logProgressSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
  progressValue: z.number().int().positive().default(1),
  note: z.string().max(1000).optional(),
  evidenceUrl: z.string().url().optional(),
})

export const logProgress = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => logProgressSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceMember(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')
    if (challenge.status !== 'active') throw new Error('Challenge is not active')

    if (challenge.endDate && new Date() > challenge.endDate) {
      throw new Error('Challenge has ended')
    }

    const [participant] = await db
      .select()
      .from(challengeParticipants)
      .where(
        and(
          eq(challengeParticipants.challengeId, data.challengeId),
          eq(challengeParticipants.memberId, member.id),
        ),
      )
      .limit(1)

    if (!participant) throw new Error('Not participating in this challenge')
    if (participant.status !== 'active') throw new Error('Already completed or withdrawn')

    if (challenge.challengeType === 'habit') {
      const todayStart = new Date()
      todayStart.setUTCHours(0, 0, 0, 0)
      const todayEnd = new Date(todayStart)
      todayEnd.setUTCDate(todayEnd.getUTCDate() + 1)

      const [existingLog] = await db
        .select({ id: challengeProgressLogs.id })
        .from(challengeProgressLogs)
        .where(
          and(
            eq(challengeProgressLogs.participantId, participant.id),
            gte(challengeProgressLogs.loggedAt, todayStart),
            lt(challengeProgressLogs.loggedAt, todayEnd),
          ),
        )
        .limit(1)

      if (existingLog) throw new Error('Already logged progress today')
    }

    const [log] = await db
      .insert(challengeProgressLogs)
      .values({
        participantId: participant.id,
        progressValue: data.progressValue,
        note: data.note,
        evidenceUrl: data.evidenceUrl,
      })
      .returning()

    const needsApproval = challenge.approvalRequired || challenge.trackingMode === 'admin_verify'
    let newProgress = participant.currentProgress
    let completed = false

    if (!needsApproval) {
      newProgress = Math.min(
        participant.currentProgress + data.progressValue,
        challenge.goalTarget,
      )

      await db
        .update(challengeParticipants)
        .set({ currentProgress: newProgress })
        .where(eq(challengeParticipants.id, participant.id))

      if (challenge.challengeType === 'team') {
        await syncTeamProgress(data.challengeId, member.id)
      }

      if (newProgress >= challenge.goalTarget) {
        const [user] = await db
          .select({ name: users.name, displayName: users.displayName })
          .from(users)
          .where(eq(users.id, session.user.id))
          .limit(1)

        await handleChallengeCompletion({
          participantId: participant.id,
          memberId: member.id,
          userId: session.user.id,
          userName: user?.name ?? null,
          userDisplayName: user?.displayName ?? null,
          workspaceId: workspace.id,
          workspaceSlug: workspace.slug,
          challenge,
        })
        completed = true
      } else {
        checkMilestoneNotification(
          session.user.id,
          challenge,
          participant.currentProgress,
          newProgress,
          workspace.slug,
        )
      }
    } else {
      const admins = await db
        .select({ userId: workspaceMembers.userId })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.role, 'workspace_admin'),
          ),
        )

      for (const admin of admins) {
        createNotification({
          userId: admin.userId,
          type: 'challenge_progress_milestone',
          title: 'Progress log awaiting approval',
          body: `A member logged progress for "${challenge.name}" that needs your approval.`,
          data: { challengeId: challenge.id, progressLogId: log.id, workspaceSlug: workspace.slug },
        }).catch(() => {})
      }
    }

    return {
      log,
      currentProgress: newProgress,
      goalTarget: challenge.goalTarget,
      completed,
      pendingApproval: needsApproval,
    }
  })

// ── approveProgressLog ───────────────────────────────────────────────────

const approveProgressLogSchema = z.object({
  slug: z.string().min(1),
  progressLogId: z.uuid(),
})

export const approveProgressLog = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => approveProgressLogSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceAdmin(data.slug)

    const [log] = await db
      .select()
      .from(challengeProgressLogs)
      .where(eq(challengeProgressLogs.id, data.progressLogId))
      .limit(1)

    if (!log) throw new Error('Progress log not found')
    if (log.approvedAt) throw new Error('Already approved')
    if (log.rejectedAt) throw new Error('Already rejected')

    const [participant] = await db
      .select()
      .from(challengeParticipants)
      .where(eq(challengeParticipants.id, log.participantId))
      .limit(1)

    if (!participant) throw new Error('Participant not found')

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, participant.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found in this workspace')

    await db
      .update(challengeProgressLogs)
      .set({ approvedAt: new Date(), approvedByMemberId: member.id })
      .where(eq(challengeProgressLogs.id, data.progressLogId))

    const newProgress = Math.min(
      participant.currentProgress + log.progressValue,
      challenge.goalTarget,
    )

    await db
      .update(challengeParticipants)
      .set({ currentProgress: newProgress })
      .where(eq(challengeParticipants.id, participant.id))

    if (challenge.challengeType === 'team') {
      await syncTeamProgress(challenge.id, participant.memberId)
    }

    const [participantUser] = await db
      .select({ userId: workspaceMembers.userId, name: users.name, displayName: users.displayName })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.id, participant.memberId))
      .limit(1)

    if (newProgress >= challenge.goalTarget && participant.status === 'active') {
      await handleChallengeCompletion({
        participantId: participant.id,
        memberId: participant.memberId,
        userId: participantUser?.userId ?? '',
        userName: participantUser?.name ?? null,
        userDisplayName: participantUser?.displayName ?? null,
        workspaceId: workspace.id,
        workspaceSlug: workspace.slug,
        challenge,
      })
    } else if (participantUser) {
      createNotification({
        userId: participantUser.userId,
        type: 'challenge_progress_approved',
        title: 'Progress approved ✓',
        body: `Your progress for "${challenge.name}" was approved.`,
        data: { challengeId: challenge.id, workspaceSlug: workspace.slug },
      }).catch(() => {})
    }

    return { currentProgress: newProgress, goalTarget: challenge.goalTarget }
  })

// ── rejectProgressLog ────────────────────────────────────────────────────

const rejectProgressLogSchema = z.object({
  slug: z.string().min(1),
  progressLogId: z.uuid(),
  reason: z.string().max(500).optional(),
})

export const rejectProgressLog = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => rejectProgressLogSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceAdmin(data.slug)

    const [log] = await db
      .select()
      .from(challengeProgressLogs)
      .where(eq(challengeProgressLogs.id, data.progressLogId))
      .limit(1)

    if (!log) throw new Error('Progress log not found')
    if (log.approvedAt) throw new Error('Already approved')
    if (log.rejectedAt) throw new Error('Already rejected')

    const [participant] = await db
      .select({ challengeId: challengeParticipants.challengeId, memberId: challengeParticipants.memberId })
      .from(challengeParticipants)
      .where(eq(challengeParticipants.id, log.participantId))
      .limit(1)

    if (!participant) throw new Error('Participant not found')

    const [challenge] = await db
      .select({ id: challenges.id, name: challenges.name, workspaceId: challenges.workspaceId })
      .from(challenges)
      .where(
        and(
          eq(challenges.id, participant.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found in this workspace')

    await db
      .update(challengeProgressLogs)
      .set({ rejectedAt: new Date(), rejectedByMemberId: member.id })
      .where(eq(challengeProgressLogs.id, data.progressLogId))

    const [participantMember] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, participant.memberId))
      .limit(1)

    if (participantMember) {
      createNotification({
        userId: participantMember.userId,
        type: 'challenge_progress_rejected',
        title: 'Progress not approved',
        body: data.reason
          ? `Your progress for "${challenge.name}" was not approved: ${data.reason}`
          : `Your progress for "${challenge.name}" was not approved.`,
        data: { challengeId: challenge.id, workspaceSlug: workspace.slug },
      }).catch(() => {})
    }

    return { success: true }
  })

// ── getMyProgress ────────────────────────────────────────────────────────

const getMyProgressSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
})

export const getMyProgress = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getMyProgressSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')

    const [participant] = await db
      .select()
      .from(challengeParticipants)
      .where(
        and(
          eq(challengeParticipants.challengeId, data.challengeId),
          eq(challengeParticipants.memberId, member.id),
        ),
      )
      .limit(1)

    if (!participant) throw new Error('Not participating in this challenge')

    const logs = await db
      .select()
      .from(challengeProgressLogs)
      .where(eq(challengeProgressLogs.participantId, participant.id))
      .orderBy(desc(challengeProgressLogs.loggedAt))
      .limit(50)

    const progressPercent = challenge.goalTarget > 0
      ? Math.min(Math.round((participant.currentProgress / challenge.goalTarget) * 100), 100)
      : 0
    const remainingToGoal = Math.max(challenge.goalTarget - participant.currentProgress, 0)

    let streakDays = 0
    if (challenge.challengeType === 'habit' && logs.length > 0) {
      const today = new Date()
      today.setUTCHours(0, 0, 0, 0)

      let checkDate = new Date(today)
      for (const log of logs) {
        const logDate = new Date(log.loggedAt!)
        logDate.setUTCHours(0, 0, 0, 0)

        if (logDate.getTime() === checkDate.getTime()) {
          streakDays++
          checkDate.setUTCDate(checkDate.getUTCDate() - 1)
        } else if (logDate.getTime() < checkDate.getTime()) {
          if (checkDate.getTime() === today.getTime()) {
            checkDate.setUTCDate(checkDate.getUTCDate() - 1)
            if (logDate.getTime() === checkDate.getTime()) {
              streakDays++
              checkDate.setUTCDate(checkDate.getUTCDate() - 1)
            } else {
              break
            }
          } else {
            break
          }
        }
      }
    }

    return {
      participant,
      logs,
      stats: { progressPercent, remainingToGoal, streakDays },
    }
  })

// ── getMyChallenges ──────────────────────────────────────────────────────

const getMyChallengesSchema = slugInput.extend({
  status: z.enum(['active', 'completed', 'withdrawn']).optional(),
})

export const getMyChallenges = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getMyChallengesSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const conditions = [
      eq(challengeParticipants.memberId, member.id),
      eq(challenges.workspaceId, workspace.id),
    ]

    if (data.status) {
      conditions.push(eq(challengeParticipants.status, data.status))
    }

    const rows = await db
      .select({
        participantId: challengeParticipants.id,
        currentProgress: challengeParticipants.currentProgress,
        participantStatus: challengeParticipants.status,
        joinedAt: challengeParticipants.joinedAt,
        completedAt: challengeParticipants.completedAt,
        challengeId: challenges.id,
        challengeName: challenges.name,
        challengeType: challenges.challengeType,
        challengeStatus: challenges.status,
        goalTarget: challenges.goalTarget,
        goalMetric: challenges.goalMetric,
        startDate: challenges.startDate,
        endDate: challenges.endDate,
        isOngoing: challenges.isOngoing,
        imageUrl: challenges.imageUrl,
        pointsReward: challenges.pointsReward,
      })
      .from(challengeParticipants)
      .innerJoin(challenges, eq(challenges.id, challengeParticipants.challengeId))
      .where(and(...conditions))
      .orderBy(
        sql`CASE WHEN ${challengeParticipants.status} = 'active' THEN 0 ELSE 1 END`,
        desc(challengeParticipants.joinedAt),
      )

    return rows.map((r) => ({
      ...r,
      progressPercent: r.goalTarget > 0
        ? Math.min(Math.round((r.currentProgress / r.goalTarget) * 100), 100)
        : 0,
    }))
  })

// ── createChallengeTeam ──────────────────────────────────────────────────

const createChallengeTeamSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
  teamName: z.string().min(1).max(255),
  department: z.string().max(255).optional(),
})

export const createChallengeTeam = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createChallengeTeamSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')
    if (challenge.challengeType !== 'team') throw new Error('Only team challenges can have teams')

    const [team] = await db
      .insert(challengeTeams)
      .values({
        challengeId: data.challengeId,
        teamName: data.teamName,
        department: data.department,
      })
      .returning()

    return team
  })

// ── autoGenerateTeams ───────────────────────────────────────────────────

const autoGenerateTeamsSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
})

export const autoGenerateTeams = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => autoGenerateTeamsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')
    if (challenge.challengeType !== 'team') throw new Error('Only team challenges can have teams')

    const departments = await db
      .select({ department: workspaceMembers.department })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          sql`${workspaceMembers.department} IS NOT NULL`,
          sql`${workspaceMembers.department} != ''`,
        ),
      )
      .groupBy(workspaceMembers.department)

    if (departments.length === 0) throw new Error('No departments found in workspace members')

    const existing = await db
      .select({ teamName: challengeTeams.teamName })
      .from(challengeTeams)
      .where(eq(challengeTeams.challengeId, data.challengeId))

    const existingNames = new Set(existing.map((t) => t.teamName))
    const toCreate = departments.filter((d) => d.department && !existingNames.has(d.department))

    if (toCreate.length === 0) return []

    const created = await db
      .insert(challengeTeams)
      .values(
        toCreate.map((d) => ({
          challengeId: data.challengeId,
          teamName: d.department!,
          department: d.department,
        })),
      )
      .returning()

    return created
  })

// ── joinChallengeTeam ───────────────────────────────────────────────────

const joinChallengeTeamSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
  challengeTeamId: z.uuid(),
})

export const joinChallengeTeam = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => joinChallengeTeamSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')
    if (challenge.challengeType !== 'team') throw new Error('Not a team challenge')
    if (challenge.status !== 'active') throw new Error('Challenge is not active')

    const [participant] = await db
      .select({ id: challengeParticipants.id })
      .from(challengeParticipants)
      .where(
        and(
          eq(challengeParticipants.challengeId, data.challengeId),
          eq(challengeParticipants.memberId, member.id),
          eq(challengeParticipants.status, 'active'),
        ),
      )
      .limit(1)

    if (!participant) throw new Error('Must be an active participant to join a team')

    const [team] = await db
      .select({ id: challengeTeams.id })
      .from(challengeTeams)
      .where(
        and(
          eq(challengeTeams.id, data.challengeTeamId),
          eq(challengeTeams.challengeId, data.challengeId),
        ),
      )
      .limit(1)

    if (!team) throw new Error('Team not found')

    const [existingMembership] = await db
      .select({ id: challengeTeamMembers.id, challengeTeamId: challengeTeamMembers.challengeTeamId })
      .from(challengeTeamMembers)
      .innerJoin(challengeTeams, eq(challengeTeams.id, challengeTeamMembers.challengeTeamId))
      .where(
        and(
          eq(challengeTeamMembers.memberId, member.id),
          eq(challengeTeams.challengeId, data.challengeId),
        ),
      )
      .limit(1)

    if (existingMembership) {
      if (existingMembership.challengeTeamId === data.challengeTeamId) {
        throw new Error('Already on this team')
      }
      throw new Error('Already on another team for this challenge')
    }

    const [membership] = await db
      .insert(challengeTeamMembers)
      .values({
        challengeTeamId: data.challengeTeamId,
        memberId: member.id,
      })
      .returning()

    await syncTeamProgress(data.challengeId, member.id)

    return membership
  })

// ── getTeamProgress (leaderboard) ───────────────────────────────────────

const getTeamProgressSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
})

export const getTeamProgress = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getTeamProgressSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')
    if (challenge.challengeType !== 'team') throw new Error('Not a team challenge')

    const teamRows = await db
      .select()
      .from(challengeTeams)
      .where(eq(challengeTeams.challengeId, data.challengeId))
      .orderBy(desc(challengeTeams.totalProgress))

    if (teamRows.length === 0) return []

    const teamIds = teamRows.map((t) => t.id)

    const memberRows = await db
      .select({
        challengeTeamId: challengeTeamMembers.challengeTeamId,
        memberId: challengeTeamMembers.memberId,
        currentProgress: challengeParticipants.currentProgress,
        participantStatus: challengeParticipants.status,
        userName: users.name,
        userDisplayName: users.displayName,
        userAvatar: users.image,
      })
      .from(challengeTeamMembers)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, challengeTeamMembers.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .innerJoin(
        challengeParticipants,
        and(
          eq(challengeParticipants.memberId, challengeTeamMembers.memberId),
          eq(challengeParticipants.challengeId, data.challengeId),
        ),
      )
      .where(inArray(challengeTeamMembers.challengeTeamId, teamIds))

    return teamRows.map((team, idx) => ({
      rank: idx + 1,
      id: team.id,
      teamName: team.teamName,
      department: team.department,
      totalProgress: team.totalProgress,
      members: memberRows
        .filter((m) => m.challengeTeamId === team.id)
        .map((m) => ({
          memberId: m.memberId,
          currentProgress: m.currentProgress,
          participantStatus: m.participantStatus,
          userName: m.userName,
          userDisplayName: m.userDisplayName,
          userAvatar: m.userAvatar,
        })),
    }))
  })

// ── completeChallenge ───────────────────────────────────────────────────

const completeChallengeSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
})

export const completeChallenge = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => completeChallengeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')
    if (challenge.status !== 'active') throw new Error('Only active challenges can be completed')

    const allParticipants = await db
      .select({
        id: challengeParticipants.id,
        memberId: challengeParticipants.memberId,
        currentProgress: challengeParticipants.currentProgress,
        status: challengeParticipants.status,
        userId: users.id,
        userName: users.name,
        userDisplayName: users.displayName,
      })
      .from(challengeParticipants)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, challengeParticipants.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(challengeParticipants.challengeId, data.challengeId))

    const activeParticipants = allParticipants.filter((p) => p.status === 'active')
    const completers = activeParticipants.filter((p) => p.currentProgress >= challenge.goalTarget)
    const nonCompleters = activeParticipants.filter((p) => p.currentProgress < challenge.goalTarget)

    for (const p of completers) {
      await handleChallengeCompletion({
        participantId: p.id,
        memberId: p.memberId,
        userId: p.userId,
        userName: p.userName,
        userDisplayName: p.userDisplayName,
        workspaceId: workspace.id,
        workspaceSlug: workspace.slug,
        challenge,
      })
    }

    if (challenge.participationPoints && challenge.participationPoints > 0) {
      for (const p of nonCompleters) {
        await awardPoints({
          workspaceId: workspace.id,
          memberId: p.memberId,
          balanceType: 'redeemable',
          type: 'challenge_participation',
          points: challenge.participationPoints,
          refType: 'challenge',
          refId: challenge.id,
        })
      }
    }

    let winningTeam: { id: string; teamName: string } | null = null

    if (challenge.challengeType === 'team') {
      const teamRows = await db
        .select()
        .from(challengeTeams)
        .where(eq(challengeTeams.challengeId, data.challengeId))
        .orderBy(desc(challengeTeams.totalProgress))

      if (teamRows.length > 0) {
        const topProgress = teamRows[0].totalProgress
        const tiedTeams = teamRows.filter((t) => t.totalProgress === topProgress)

        if (tiedTeams.length === 1) {
          winningTeam = tiedTeams[0]
        } else {
          const tiedTeamIds = tiedTeams.map((t) => t.id)
          const avgCompletionRows = await db
            .select({
              challengeTeamId: challengeTeamMembers.challengeTeamId,
              avgCompletion: avg(challengeParticipants.completedAt).as('avg_completion'),
            })
            .from(challengeTeamMembers)
            .innerJoin(
              challengeParticipants,
              and(
                eq(challengeParticipants.memberId, challengeTeamMembers.memberId),
                eq(challengeParticipants.challengeId, data.challengeId),
                eq(challengeParticipants.status, 'completed'),
              ),
            )
            .where(inArray(challengeTeamMembers.challengeTeamId, tiedTeamIds))
            .groupBy(challengeTeamMembers.challengeTeamId)
            .orderBy(asc(sql`avg_completion`))

          const winnerId = avgCompletionRows[0]?.challengeTeamId ?? tiedTeams[0].id
          winningTeam = tiedTeams.find((t) => t.id === winnerId) ?? tiedTeams[0]
        }

        if (winningTeam && challenge.teamWinnerBonusPoints && challenge.teamWinnerBonusPoints > 0) {
          const winnerMembers = await db
            .select({
              memberId: challengeTeamMembers.memberId,
              userId: users.id,
            })
            .from(challengeTeamMembers)
            .innerJoin(workspaceMembers, eq(workspaceMembers.id, challengeTeamMembers.memberId))
            .innerJoin(users, eq(users.id, workspaceMembers.userId))
            .where(eq(challengeTeamMembers.challengeTeamId, winningTeam.id))

          for (const wm of winnerMembers) {
            await awardPoints({
              workspaceId: workspace.id,
              memberId: wm.memberId,
              balanceType: 'redeemable',
              type: 'challenge_team_win',
              points: challenge.teamWinnerBonusPoints,
              refType: 'challenge',
              refId: challenge.id,
            })

            createNotification({
              userId: wm.userId,
              type: 'challenge_team_won',
              title: `Your team won! 🏆`,
              body: `Team "${winningTeam!.teamName}" won the challenge "${challenge.name}" and earned ${challenge.teamWinnerBonusPoints} bonus points!`,
              data: { challengeId: challenge.id, workspaceSlug: workspace.slug },
            }).catch(() => {})
          }
        }
      }
    }

    if (nonCompleters.length > 0) {
      await db
        .update(challengeParticipants)
        .set({ status: 'withdrawn' })
        .where(
          and(
            eq(challengeParticipants.challengeId, data.challengeId),
            eq(challengeParticipants.status, 'active'),
          ),
        )
    }

    const [updated] = await db
      .update(challenges)
      .set({ status: 'completed', updatedAt: new Date() })
      .where(eq(challenges.id, data.challengeId))
      .returning()

    return {
      challenge: updated,
      completedCount: completers.length,
      participationCount: nonCompleters.length,
      winningTeam: winningTeam ? { id: winningTeam.id, teamName: winningTeam.teamName } : null,
    }
  })

// ── getPendingProgressLogs ───────────────────────────────────────────────

const getPendingProgressLogsSchema = z.object({
  slug: z.string().min(1),
  challengeId: z.uuid(),
})

export const getPendingProgressLogs = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getPendingProgressLogsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [challenge] = await db
      .select()
      .from(challenges)
      .where(
        and(
          eq(challenges.id, data.challengeId),
          eq(challenges.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!challenge) throw new Error('Challenge not found')

    const logs = await db
      .select({
        id: challengeProgressLogs.id,
        progressValue: challengeProgressLogs.progressValue,
        note: challengeProgressLogs.note,
        evidenceUrl: challengeProgressLogs.evidenceUrl,
        loggedAt: challengeProgressLogs.loggedAt,
        participantId: challengeProgressLogs.participantId,
        memberId: challengeParticipants.memberId,
        currentProgress: challengeParticipants.currentProgress,
        userName: users.name,
        userDisplayName: users.displayName,
        userAvatar: users.image,
      })
      .from(challengeProgressLogs)
      .innerJoin(
        challengeParticipants,
        eq(challengeParticipants.id, challengeProgressLogs.participantId),
      )
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, challengeParticipants.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(challengeParticipants.challengeId, data.challengeId),
          sql`${challengeProgressLogs.approvedAt} IS NULL`,
          sql`${challengeProgressLogs.rejectedAt} IS NULL`,
        ),
      )
      .orderBy(desc(challengeProgressLogs.loggedAt))

    return { logs, challenge: { goalTarget: challenge.goalTarget, goalMetric: challenge.goalMetric, name: challenge.name } }
  })

// ── Internal helpers ─────────────────────────────────────────────────────

async function syncTeamProgress(challengeId: string, memberId: string) {
  const [teamMembership] = await db
    .select({ challengeTeamId: challengeTeamMembers.challengeTeamId })
    .from(challengeTeamMembers)
    .where(eq(challengeTeamMembers.memberId, memberId))
    .limit(1)

  if (!teamMembership) return

  const [progressSum] = await db
    .select({
      total: sql<number>`coalesce(sum(${challengeParticipants.currentProgress}), 0)`,
    })
    .from(challengeParticipants)
    .innerJoin(
      challengeTeamMembers,
      and(
        eq(challengeTeamMembers.memberId, challengeParticipants.memberId),
        eq(challengeTeamMembers.challengeTeamId, teamMembership.challengeTeamId),
      ),
    )
    .where(eq(challengeParticipants.challengeId, challengeId))

  await db
    .update(challengeTeams)
    .set({ totalProgress: Number(progressSum?.total ?? 0) })
    .where(eq(challengeTeams.id, teamMembership.challengeTeamId))
}

function checkMilestoneNotification(
  userId: string,
  challenge: typeof challenges.$inferSelect,
  oldProgress: number,
  newProgress: number,
  workspaceSlug: string,
) {
  const milestones = [0.5, 0.75]
  for (const m of milestones) {
    const threshold = Math.floor(challenge.goalTarget * m)
    if (oldProgress < threshold && newProgress >= threshold) {
      createNotification({
        userId,
        type: 'challenge_progress_milestone',
        title: `${Math.round(m * 100)}% milestone reached!`,
        body: `You're ${Math.round(m * 100)}% of the way through "${challenge.name}".`,
        data: { challengeId: challenge.id, workspaceSlug },
      }).catch(() => {})
      break
    }
  }
}

async function notifyEligibleMembers(
  workspaceId: string,
  workspaceSlug: string,
  challenge: typeof challenges.$inferSelect,
) {
  const conditions = [
    eq(workspaceMembers.workspaceId, workspaceId),
    eq(workspaceMembers.status, 'active'),
  ]

  if (challenge.departmentFilter && challenge.departmentFilter.length > 0) {
    conditions.push(
      sql`${workspaceMembers.department} IN (${sql.join(
        challenge.departmentFilter.map((d) => sql`${d}`),
        sql`, `,
      )})`,
    )
  }

  const members = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(and(...conditions))

  for (const m of members) {
    createNotification({
      userId: m.userId,
      type: 'challenge_available',
      title: `New challenge: ${challenge.name}`,
      body: `A new ${challenge.challengeType} challenge is now active. Join and start earning points!`,
      data: { challengeId: challenge.id, workspaceSlug },
    }).catch(() => {})
  }
}
