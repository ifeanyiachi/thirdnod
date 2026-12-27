import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, sql, isNull, count, desc, countDistinct } from 'drizzle-orm'
import { db } from './db'
import {
  badgeDefinitions,
  memberBadges,
  streakRecords,
  memberLevels,
  levelDefinitions,
  workspaceMembers,
  nods,
  nodRecipients,
  nodValueTags,
  nodReactions,
  pointsTransactions,
  users,
  workspaces,
  notificationPreferences,
} from './db/schema'
import { requireWorkspaceMember, requirePermission, requireWorkspaceManager } from './workspace-auth'
import { awardPoints } from './services/points'
import { createNotification } from './notification.functions'
import { sendBadgeEarnedEmail, sendLevelUpEmail } from './services/email-dispatch'

// ── Types ───────────────────────────────────────────────────────────────

type TriggerRule = {
  type: string
  threshold: number
  valueId?: string
}

const TRIGGER_TYPES = [
  'recognition_given_count',
  'recognition_received_count',
  'value_tag_count',
  'streak_length',
  'points_given_total',
  'points_earned_total',
  'unique_recipients',
  'reactions_received',
] as const

const DEFAULT_LEVELS = [
  { level: 1, name: 'Newcomer', minPoints: 0, emoji: '🌱' },
  { level: 2, name: 'Contributor', minPoints: 100, emoji: '🌿' },
  { level: 3, name: 'Advocate', minPoints: 500, emoji: '🌟' },
  { level: 4, name: 'Champion', minPoints: 1500, emoji: '👑' },
  { level: 5, name: 'Legend', minPoints: 5000, emoji: '🌞' },
]

// ── Schemas ──────────────────────────────────────────────────────────────

// Badges pay points nobody is charged for, so one badge can't pay more than this.
const MAX_BADGE_BONUS_POINTS = 1000

const getBadgeDefsSchema = z.object({
  slug: z.string(),
  category: z.enum(['automatic', 'manual']).optional(),
  includeRetired: z.boolean().optional().default(false),
})

const memberIdSchema = z.object({ memberId: z.uuid() })

const slugSchema = z.object({ slug: z.string() })

const recentAwardsSchema = z.object({
  slug: z.string(),
  limit: z.number().int().min(1).max(50).optional().default(10),
})

const triggerRuleSchema = z.object({
  type: z.enum(TRIGGER_TYPES),
  threshold: z.number().int().positive(),
  valueId: z.uuid().optional(),
})

const createBadgeSchema = z.object({
  slug: z.string(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  emoji: z.string().max(10).optional(),
  iconUrl: z.url().max(500).optional(),
  category: z.enum(['automatic', 'manual']),
  triggerRule: triggerRuleSchema.optional(),
  bonusPoints: z.number().int().min(0).max(MAX_BADGE_BONUS_POINTS).optional().default(0),
})

const updateBadgeSchema = z.object({
  slug: z.string(),
  badgeDefinitionId: z.uuid(),
  name: z.string().min(1).max(100).optional(),
  description: z.string().max(500).optional(),
  emoji: z.string().max(10).optional(),
  iconUrl: z.url().max(500).nullable().optional(),
  triggerRule: triggerRuleSchema.optional(),
  bonusPoints: z.number().int().min(0).max(MAX_BADGE_BONUS_POINTS).optional(),
  isActive: z.boolean().optional(),
  displayOrder: z.number().int().optional(),
})

const deleteBadgeSchema = z.object({
  slug: z.string(),
  badgeDefinitionId: z.uuid(),
})

const awardBadgeSchema = z.object({
  slug: z.string(),
  badgeDefinitionId: z.uuid(),
  memberId: z.uuid(),
  note: z.string().max(500).optional(),
})

const revokeBadgeSchema = z.object({
  slug: z.string(),
  memberBadgeId: z.uuid(),
})

const streakSchema = z.object({
  memberId: z.uuid(),
  streakType: z.enum(['weekly_recognition', 'daily_recognition']).optional().default('weekly_recognition'),
})

const streakLeaderboardSchema = z.object({
  slug: z.string(),
  streakType: z.enum(['weekly_recognition', 'daily_recognition']).optional().default('weekly_recognition'),
  limit: z.number().int().min(1).max(50).optional().default(10),
})

const levelDefsSchema = z.object({ slug: z.string() })

const updateLevelDefsSchema = z.object({
  slug: z.string(),
  levels: z.array(z.object({
    level: z.number().int().min(1).max(20),
    name: z.string().min(1).max(50),
    minPoints: z.number().int().min(0),
    emoji: z.string().max(10).optional(),
  })).min(2).max(20),
})

// ── Badge Definitions — Queries ─────────────────────────────────────────

export const getBadgeDefinitions = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => getBadgeDefsSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)
    const conditions = [eq(badgeDefinitions.workspaceId, workspace.id)]

    if (data.category) {
      conditions.push(eq(badgeDefinitions.category, data.category))
    }
    if (!data.includeRetired) {
      conditions.push(isNull(badgeDefinitions.retiredAt))
    }

    const rows = await db
      .select()
      .from(badgeDefinitions)
      .where(and(...conditions))
      .orderBy(badgeDefinitions.displayOrder)

    return rows.map((r) => ({
      ...r,
      triggerRule: r.triggerRule as TriggerRule | null,
    }))
  })

export const getMemberBadges = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => memberIdSchema.parse(d))
  .handler(async ({ data }) => {
    return db
      .select({
        id: memberBadges.id,
        earnedAt: memberBadges.earnedAt,
        note: memberBadges.note,
        badgeId: badgeDefinitions.id,
        badgeName: badgeDefinitions.name,
        badgeDescription: badgeDefinitions.description,
        badgeEmoji: badgeDefinitions.emoji,
        badgeIconUrl: badgeDefinitions.iconUrl,
        badgeCategory: badgeDefinitions.category,
        badgeRetiredAt: badgeDefinitions.retiredAt,
        awardedByName: users.name,
      })
      .from(memberBadges)
      .innerJoin(badgeDefinitions, eq(badgeDefinitions.id, memberBadges.badgeDefinitionId))
      .leftJoin(
        workspaceMembers,
        eq(workspaceMembers.id, memberBadges.awardedByMemberId),
      )
      .leftJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(memberBadges.memberId, data.memberId))
      .orderBy(desc(memberBadges.earnedAt))
  })

export const getMyBadges = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => slugSchema.parse(d))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)
    return getMemberBadges({ data: { memberId: member.id } })
  })

export const getRecentBadgeAwards = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => recentAwardsSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)
    return db
      .select({
        id: memberBadges.id,
        earnedAt: memberBadges.earnedAt,
        note: memberBadges.note,
        memberName: users.name,
        memberImage: users.image,
        badgeName: badgeDefinitions.name,
        badgeEmoji: badgeDefinitions.emoji,
        badgeCategory: badgeDefinitions.category,
      })
      .from(memberBadges)
      .innerJoin(badgeDefinitions, eq(badgeDefinitions.id, memberBadges.badgeDefinitionId))
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, memberBadges.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(badgeDefinitions.workspaceId, workspace.id))
      .orderBy(desc(memberBadges.earnedAt))
      .limit(data.limit)
  })

// ── Badge Definitions — Mutations ───────────────────────────────────────

export const createBadgeDefinition = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => createBadgeSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'badges.manage')

    if (data.category === 'automatic' && !data.triggerRule) {
      throw new Error('Automatic badges require a trigger rule')
    }

    const [badge] = await db
      .insert(badgeDefinitions)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description ?? null,
        emoji: data.emoji ?? null,
        iconUrl: data.iconUrl ?? null,
        category: data.category,
        triggerRule: data.triggerRule ?? null,
        bonusPoints: data.bonusPoints,
      })
      .returning()

    return { ...badge!, triggerRule: badge!.triggerRule as TriggerRule | null }
  })

export const updateBadgeDefinition = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => updateBadgeSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'badges.manage')

    const { slug: _s, badgeDefinitionId, ...updates } = data
    const setValues: Record<string, unknown> = { updatedAt: new Date() }

    if (updates.name !== undefined) setValues.name = updates.name
    if (updates.description !== undefined) setValues.description = updates.description
    if (updates.emoji !== undefined) setValues.emoji = updates.emoji
    if (updates.iconUrl !== undefined) setValues.iconUrl = updates.iconUrl
    if (updates.triggerRule !== undefined) setValues.triggerRule = updates.triggerRule
    if (updates.bonusPoints !== undefined) setValues.bonusPoints = updates.bonusPoints
    if (updates.isActive !== undefined) setValues.isActive = updates.isActive
    if (updates.displayOrder !== undefined) setValues.displayOrder = updates.displayOrder

    const [updated] = await db
      .update(badgeDefinitions)
      .set(setValues)
      .where(and(eq(badgeDefinitions.id, badgeDefinitionId), eq(badgeDefinitions.workspaceId, workspace.id)))
      .returning()

    if (!updated) throw new Error('Badge not found')
    return { ...updated, triggerRule: updated.triggerRule as TriggerRule | null }
  })

export const deleteBadgeDefinition = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => deleteBadgeSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'badges.manage')

    const retired = await db
      .update(badgeDefinitions)
      .set({ retiredAt: new Date(), isActive: false, updatedAt: new Date() })
      .where(and(eq(badgeDefinitions.id, data.badgeDefinitionId), eq(badgeDefinitions.workspaceId, workspace.id)))
      .returning({ id: badgeDefinitions.id })

    if (retired.length === 0) throw new Error('Badge not found')

    return { success: true }
  })

// ── Manual Badge Award / Revoke ──────────────────────────────────────────

export const awardBadge = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => awardBadgeSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace, member: awarder } = await requireWorkspaceManager(data.slug)

    const [badge] = await db
      .select()
      .from(badgeDefinitions)
      .where(
        and(
          eq(badgeDefinitions.id, data.badgeDefinitionId),
          eq(badgeDefinitions.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!badge) throw new Error('Badge not found')
    if (badge.category !== 'manual') throw new Error('Only manual badges can be awarded directly')
    if (!badge.isActive || badge.retiredAt) throw new Error('Badge is not active')

    const [targetMember] = await db
      .select({ id: workspaceMembers.id, userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!targetMember) throw new Error('Member not found in this workspace')

    const [existing] = await db
      .select({ id: memberBadges.id })
      .from(memberBadges)
      .where(
        and(
          eq(memberBadges.memberId, data.memberId),
          eq(memberBadges.badgeDefinitionId, data.badgeDefinitionId),
        ),
      )
      .limit(1)

    if (existing) throw new Error('Member already has this badge')

    const [award] = await db
      .insert(memberBadges)
      .values({
        memberId: data.memberId,
        badgeDefinitionId: data.badgeDefinitionId,
        awardedByMemberId: awarder.id,
        note: data.note ?? null,
      })
      .returning()

    if (badge.bonusPoints && badge.bonusPoints > 0) {
      await awardPoints({
        workspaceId: workspace.id,
        memberId: data.memberId,
        balanceType: 'redeemable',
        type: 'badge_bonus',
        points: badge.bonusPoints,
        refType: 'badge',
        refId: badge.id,
      })
      await checkLevelProgression(workspace.id, data.memberId)
    }

    fireBadgeNotification(targetMember.userId, badge.name, badge.emoji, workspace.slug, workspace.name, data.note).catch(console.error)

    return award!
  })

export const revokeBadge = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => revokeBadgeSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'badges.manage')

    const [award] = await db
      .select({
        id: memberBadges.id,
        memberId: memberBadges.memberId,
        badgeDefinitionId: memberBadges.badgeDefinitionId,
        feedPostId: memberBadges.feedPostId,
      })
      .from(memberBadges)
      .innerJoin(badgeDefinitions, eq(badgeDefinitions.id, memberBadges.badgeDefinitionId))
      .where(
        and(
          eq(memberBadges.id, data.memberBadgeId),
          eq(badgeDefinitions.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!award) throw new Error('Badge award not found')

    const [badge] = await db
      .select({ bonusPoints: badgeDefinitions.bonusPoints })
      .from(badgeDefinitions)
      .where(eq(badgeDefinitions.id, award.badgeDefinitionId))
      .limit(1)

    await db.delete(memberBadges).where(eq(memberBadges.id, data.memberBadgeId))

    if (award.feedPostId) {
      await db
        .update(nods)
        .set({ deletedAt: new Date() })
        .where(eq(nods.id, award.feedPostId))
    }

    if (badge?.bonusPoints && badge.bonusPoints > 0) {
      await awardPoints({
        workspaceId: workspace.id,
        memberId: award.memberId,
        balanceType: 'redeemable',
        type: 'adjustment',
        points: -badge.bonusPoints,
        refType: 'badge_revoke',
        refId: award.badgeDefinitionId,
      })
    }

    return { success: true }
  })

// ── Automatic Badge Engine (Internal) ────────────────────────────────────

async function computeMetric(
  workspaceId: string,
  memberId: string,
  triggerRule: TriggerRule,
): Promise<number> {
  const [member] = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.id, memberId))
    .limit(1)

  if (!member) return 0
  const userId = member.userId

  switch (triggerRule.type) {
    case 'recognition_given_count': {
      const [result] = await db
        .select({ value: count() })
        .from(nods)
        .where(
          and(
            eq(nods.senderId, userId),
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            sql`NOT EXISTS (
              SELECT 1 FROM nod_recipients nr
              WHERE nr.nod_id = ${nods.id}
              AND nr.claimed_by_user_id = ${userId}
            )`,
          ),
        )
      return Number(result?.value ?? 0)
    }

    case 'recognition_received_count': {
      const [result] = await db
        .select({ value: count() })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nodRecipients.claimedByUserId, userId),
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            sql`${nods.senderId} != ${userId}`,
          ),
        )
      return Number(result?.value ?? 0)
    }

    case 'value_tag_count': {
      if (triggerRule.valueId) {
        const [result] = await db
          .select({ value: count() })
          .from(nodValueTags)
          .innerJoin(nods, eq(nods.id, nodValueTags.nodId))
          .where(
            and(
              eq(nods.senderId, userId),
              eq(nods.workspaceId, workspaceId),
              eq(nods.status, 'published'),
              isNull(nods.deletedAt),
              eq(nodValueTags.workspaceValueId, triggerRule.valueId),
            ),
          )
        return Number(result?.value ?? 0)
      }
      const rows = await db
        .select({ value: count() })
        .from(nodValueTags)
        .innerJoin(nods, eq(nods.id, nodValueTags.nodId))
        .where(
          and(
            eq(nods.senderId, userId),
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
          ),
        )
        .groupBy(nodValueTags.workspaceValueId)
        .orderBy(desc(count()))
        .limit(1)
      return Number(rows[0]?.value ?? 0)
    }

    case 'streak_length': {
      const [streak] = await db
        .select({ currentStreak: streakRecords.currentStreak })
        .from(streakRecords)
        .where(
          and(
            eq(streakRecords.memberId, memberId),
            eq(streakRecords.streakType, 'weekly_recognition'),
          ),
        )
        .limit(1)
      return streak?.currentStreak ?? 0
    }

    case 'points_given_total': {
      const [result] = await db
        .select({ value: sql<number>`COALESCE(SUM(ABS(${pointsTransactions.points})), 0)` })
        .from(pointsTransactions)
        .where(
          and(
            eq(pointsTransactions.memberId, memberId),
            eq(pointsTransactions.workspaceId, workspaceId),
            eq(pointsTransactions.type, 'given'),
            eq(pointsTransactions.balanceType, 'allowance'),
          ),
        )
      return Number(result?.value ?? 0)
    }

    case 'points_earned_total': {
      const [result] = await db
        .select({ value: workspaceMembers.pointsEarnedLifetime })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.id, memberId))
        .limit(1)
      return result?.value ?? 0
    }

    case 'unique_recipients': {
      const [result] = await db
        .select({ value: countDistinct(nodRecipients.claimedByUserId) })
        .from(nodRecipients)
        .innerJoin(nods, eq(nods.id, nodRecipients.nodId))
        .where(
          and(
            eq(nods.senderId, userId),
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
            sql`${nodRecipients.claimedByUserId} != ${userId}`,
          ),
        )
      return Number(result?.value ?? 0)
    }

    case 'reactions_received': {
      const [result] = await db
        .select({ value: count() })
        .from(nodReactions)
        .innerJoin(nods, eq(nods.id, nodReactions.nodId))
        .innerJoin(nodRecipients, eq(nodRecipients.nodId, nods.id))
        .where(
          and(
            eq(nodRecipients.claimedByUserId, userId),
            eq(nods.workspaceId, workspaceId),
            eq(nods.status, 'published'),
            isNull(nods.deletedAt),
          ),
        )
      return Number(result?.value ?? 0)
    }

    default:
      return 0
  }
}

export async function checkAndAwardBadges(
  workspaceId: string,
  memberId: string,
  triggerTypes: string[],
): Promise<void> {
  const candidateBadges = await db
    .select()
    .from(badgeDefinitions)
    .where(
      and(
        eq(badgeDefinitions.workspaceId, workspaceId),
        eq(badgeDefinitions.category, 'automatic'),
        eq(badgeDefinitions.isActive, true),
        isNull(badgeDefinitions.retiredAt),
      ),
    )

  const relevant = candidateBadges.filter(
    (b) => b.triggerRule && triggerTypes.includes((b.triggerRule as TriggerRule).type),
  )

  if (relevant.length === 0) return

  const existingAwards = await db
    .select({ badgeDefinitionId: memberBadges.badgeDefinitionId })
    .from(memberBadges)
    .where(eq(memberBadges.memberId, memberId))

  const existingIds = new Set(existingAwards.map((a) => a.badgeDefinitionId))

  let userId: string | null = null

  for (const badge of relevant) {
    if (existingIds.has(badge.id)) continue

    const rule = badge.triggerRule as TriggerRule
    const currentValue = await computeMetric(workspaceId, memberId, rule)

    if (currentValue >= rule.threshold) {
      try {
        const [inserted] = await db
          .insert(memberBadges)
          .values({
            memberId,
            badgeDefinitionId: badge.id,
          })
          .onConflictDoNothing()
          .returning({ id: memberBadges.id })

        if (!inserted) continue

        if (badge.bonusPoints && badge.bonusPoints > 0) {
          await awardPoints({
            workspaceId,
            memberId,
            balanceType: 'redeemable',
            type: 'badge_bonus',
            points: badge.bonusPoints,
            refType: 'badge',
            refId: badge.id,
          })
          await checkLevelProgression(workspaceId, memberId)
        }

        if (!userId) {
          const [m] = await db
            .select({ userId: workspaceMembers.userId })
            .from(workspaceMembers)
            .where(eq(workspaceMembers.id, memberId))
            .limit(1)
          userId = m?.userId ?? null
        }

        if (userId) {
          const [ws] = await db
            .select({ slug: workspaces.slug, name: workspaces.name })
            .from(workspaces)
            .where(eq(workspaces.id, workspaceId))
            .limit(1)
          if (ws) {
            fireBadgeNotification(userId, badge.name, badge.emoji, ws.slug, ws.name, null).catch(console.error)
          }
        }
      } catch {
        // unique constraint violation — already awarded
      }
    }
  }
}

// ── Streak Logic ─────────────────────────────────────────────────────────

export const getMemberStreak = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => streakSchema.parse(d))
  .handler(async ({ data }) => {
    const [streak] = await db
      .select()
      .from(streakRecords)
      .where(
        and(
          eq(streakRecords.memberId, data.memberId),
          eq(streakRecords.streakType, data.streakType),
        ),
      )
      .limit(1)

    if (!streak) {
      return { currentStreak: 0, longestStreak: 0, lastActivityDate: null, streakStartDate: null }
    }

    return {
      currentStreak: streak.currentStreak ?? 0,
      longestStreak: streak.longestStreak ?? 0,
      lastActivityDate: streak.lastActivityDate,
      streakStartDate: streak.streakStartDate,
    }
  })

export const getStreakLeaderboard = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => streakLeaderboardSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    return db
      .select({
        memberId: streakRecords.memberId,
        currentStreak: streakRecords.currentStreak,
        longestStreak: streakRecords.longestStreak,
        userName: users.name,
        userDisplayName: users.displayName,
        userImage: users.image,
        department: workspaceMembers.department,
      })
      .from(streakRecords)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, streakRecords.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(streakRecords.streakType, data.streakType),
          sql`${streakRecords.currentStreak} > 0`,
        ),
      )
      .orderBy(desc(streakRecords.currentStreak))
      .limit(data.limit)
  })

function getISOWeek(d: Date): string {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  date.setUTCDate(date.getUTCDate() + 4 - (date.getUTCDay() || 7))
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7)
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`
}

function getPreviousISOWeek(weekStr: string): string {
  const [yearStr, weekPart] = weekStr.split('-W')
  let year = parseInt(yearStr!)
  let week = parseInt(weekPart!) - 1
  if (week < 1) {
    year -= 1
    week = 52
  }
  return `${year}-W${String(week).padStart(2, '0')}`
}

export async function updateStreak(
  memberId: string,
  streakType: 'weekly_recognition' | 'daily_recognition' = 'weekly_recognition',
): Promise<void> {
  const today = new Date()
  const todayStr = today.toISOString().split('T')[0]!

  const [existing] = await db
    .select()
    .from(streakRecords)
    .where(
      and(
        eq(streakRecords.memberId, memberId),
        eq(streakRecords.streakType, streakType),
      ),
    )
    .limit(1)

  if (streakType === 'weekly_recognition') {
    const currentWeek = getISOWeek(today)

    if (!existing) {
      await db.insert(streakRecords).values({
        memberId,
        streakType,
        currentStreak: 1,
        longestStreak: 1,
        lastActivityDate: todayStr,
        streakStartDate: todayStr,
      })
      return
    }

    if (!existing.lastActivityDate) {
      await db
        .update(streakRecords)
        .set({
          currentStreak: 1,
          longestStreak: Math.max(existing.longestStreak ?? 0, 1),
          lastActivityDate: todayStr,
          streakStartDate: todayStr,
          updatedAt: new Date(),
        })
        .where(eq(streakRecords.id, existing.id))
      return
    }

    const lastWeek = getISOWeek(new Date(existing.lastActivityDate))

    if (lastWeek === currentWeek) return

    const prevWeek = getPreviousISOWeek(currentWeek)
    if (lastWeek === prevWeek) {
      const newStreak = (existing.currentStreak ?? 0) + 1
      await db
        .update(streakRecords)
        .set({
          currentStreak: newStreak,
          longestStreak: Math.max(existing.longestStreak ?? 0, newStreak),
          lastActivityDate: todayStr,
          updatedAt: new Date(),
        })
        .where(eq(streakRecords.id, existing.id))
    } else {
      await db
        .update(streakRecords)
        .set({
          currentStreak: 1,
          longestStreak: Math.max(existing.longestStreak ?? 0, 1),
          lastActivityDate: todayStr,
          streakStartDate: todayStr,
          updatedAt: new Date(),
        })
        .where(eq(streakRecords.id, existing.id))
    }
  } else {
    if (!existing) {
      await db.insert(streakRecords).values({
        memberId,
        streakType,
        currentStreak: 1,
        longestStreak: 1,
        lastActivityDate: todayStr,
        streakStartDate: todayStr,
      })
      return
    }

    if (existing.lastActivityDate === todayStr) return

    const yesterday = new Date(today)
    yesterday.setUTCDate(yesterday.getUTCDate() - 1)
    const yesterdayStr = yesterday.toISOString().split('T')[0]

    if (existing.lastActivityDate === yesterdayStr) {
      const newStreak = (existing.currentStreak ?? 0) + 1
      await db
        .update(streakRecords)
        .set({
          currentStreak: newStreak,
          longestStreak: Math.max(existing.longestStreak ?? 0, newStreak),
          lastActivityDate: todayStr,
          updatedAt: new Date(),
        })
        .where(eq(streakRecords.id, existing.id))
    } else {
      await db
        .update(streakRecords)
        .set({
          currentStreak: 1,
          longestStreak: Math.max(existing.longestStreak ?? 0, 1),
          lastActivityDate: todayStr,
          streakStartDate: todayStr,
          updatedAt: new Date(),
        })
        .where(eq(streakRecords.id, existing.id))
    }
  }
}

// ── Level System ─────────────────────────────────────────────────────────

export const getMemberLevel = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => memberIdSchema.parse(d))
  .handler(async ({ data }) => {
    const [level] = await db
      .select()
      .from(memberLevels)
      .where(eq(memberLevels.memberId, data.memberId))
      .limit(1)

    if (!level) {
      return {
        level: 1,
        levelName: 'Newcomer',
        totalPointsEarned: 0,
        pointsToNextLevel: 100,
        progressPercent: 0,
      }
    }

    const [member] = await db
      .select({ id: workspaceMembers.id, workspaceId: workspaceMembers.workspaceId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, data.memberId))
      .limit(1)

    const levels = member
      ? await getWorkspaceLevelDefs(member.workspaceId)
      : DEFAULT_LEVELS

    const currentDef = levels.find((l) => l.level === level.level)
    const nextDef = levels.find((l) => l.level === (level.level ?? 1) + 1)

    const pointsToNextLevel = nextDef
      ? nextDef.minPoints - (level.totalPointsEarned ?? 0)
      : 0

    const progressPercent = nextDef && currentDef
      ? Math.min(100, Math.round(
          (((level.totalPointsEarned ?? 0) - currentDef.minPoints) /
            (nextDef.minPoints - currentDef.minPoints)) * 100,
        ))
      : 100

    return {
      level: level.level ?? 1,
      levelName: level.levelName ?? 'Newcomer',
      totalPointsEarned: level.totalPointsEarned ?? 0,
      pointsToNextLevel: Math.max(0, pointsToNextLevel),
      progressPercent,
    }
  })

export const getLevelDefinitions = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => levelDefsSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)
    const defs = await db
      .select()
      .from(levelDefinitions)
      .where(eq(levelDefinitions.workspaceId, workspace.id))
      .orderBy(levelDefinitions.level)

    if (defs.length > 0) return defs

    return DEFAULT_LEVELS.map((l) => ({
      ...l,
      id: '',
      workspaceId: workspace.id,
      createdAt: null as Date | null,
      updatedAt: null as Date | null,
    }))
  })

export const updateLevelDefinitions = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => updateLevelDefsSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'badges.manage')

    const sorted = [...data.levels].sort((a, b) => a.level - b.level)
    if (sorted[0]!.minPoints !== 0) throw new Error('Level 1 must start at 0 points')

    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i]!.level !== sorted[i - 1]!.level + 1) {
        throw new Error('Levels must be contiguous')
      }
      if (sorted[i]!.minPoints <= sorted[i - 1]!.minPoints) {
        throw new Error('minPoints must be strictly increasing')
      }
    }

    await db.transaction(async (tx) => {
      await tx
        .delete(levelDefinitions)
        .where(eq(levelDefinitions.workspaceId, workspace.id))

      await tx
        .insert(levelDefinitions)
        .values(sorted.map((l) => ({ ...l, workspaceId: workspace.id })))

      const members = await tx
        .select({
          memberId: workspaceMembers.id,
          pointsEarned: workspaceMembers.pointsEarnedLifetime,
        })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.workspaceId, workspace.id))

      for (const m of members) {
        const pts = m.pointsEarned ?? 0
        let newLevel = sorted[0]!
        for (const l of sorted) {
          if (pts >= l.minPoints) newLevel = l
        }

        const [existing] = await tx
          .select({ level: memberLevels.level })
          .from(memberLevels)
          .where(eq(memberLevels.memberId, m.memberId))
          .limit(1)

        const effectiveLevel = existing
          ? Math.max(existing.level ?? 1, newLevel.level)
          : newLevel.level

        const effectiveDef = sorted.find((l) => l.level === effectiveLevel) ?? newLevel

        await tx
          .insert(memberLevels)
          .values({
            memberId: m.memberId,
            level: effectiveDef.level,
            levelName: effectiveDef.name,
            totalPointsEarned: pts,
          })
          .onConflictDoUpdate({
            target: memberLevels.memberId,
            set: {
              level: effectiveDef.level,
              levelName: effectiveDef.name,
              totalPointsEarned: pts,
              updatedAt: new Date(),
            },
          })
      }
    })

    return { success: true }
  })

async function getWorkspaceLevelDefs(workspaceId: string) {
  const defs = await db
    .select({ level: levelDefinitions.level, name: levelDefinitions.name, minPoints: levelDefinitions.minPoints, emoji: levelDefinitions.emoji })
    .from(levelDefinitions)
    .where(eq(levelDefinitions.workspaceId, workspaceId))
    .orderBy(levelDefinitions.level)

  return defs.length > 0 ? defs : DEFAULT_LEVELS
}

export async function checkLevelProgression(
  workspaceId: string,
  memberId: string,
): Promise<void> {
  const [member] = await db
    .select({ pointsEarned: workspaceMembers.pointsEarnedLifetime })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.id, memberId))
    .limit(1)

  if (!member) return

  const pts = member.pointsEarned ?? 0
  const levels = await getWorkspaceLevelDefs(workspaceId)

  let newLevelDef = levels[0]!
  for (const l of levels) {
    if (pts >= l.minPoints) newLevelDef = l
  }

  const [existing] = await db
    .select()
    .from(memberLevels)
    .where(eq(memberLevels.memberId, memberId))
    .limit(1)

  if (!existing) {
    await db.insert(memberLevels).values({
      memberId,
      level: newLevelDef.level,
      levelName: newLevelDef.name,
      totalPointsEarned: pts,
    })
    return
  }

  if (newLevelDef.level > (existing.level ?? 1)) {
    await db
      .update(memberLevels)
      .set({
        level: newLevelDef.level,
        levelName: newLevelDef.name,
        totalPointsEarned: pts,
        updatedAt: new Date(),
      })
      .where(eq(memberLevels.memberId, memberId))

    fireLevelUpNotification(workspaceId, memberId, newLevelDef.level, newLevelDef.name).catch(console.error)
  } else {
    await db
      .update(memberLevels)
      .set({ totalPointsEarned: pts, updatedAt: new Date() })
      .where(eq(memberLevels.memberId, memberId))
  }
}

// ── Notification Helpers ────────────────────────────────────────────────

async function resolveUserForMember(memberId: string) {
  const [row] = await db
    .select({ userId: workspaceMembers.userId, email: users.email })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .where(eq(workspaceMembers.id, memberId))
    .limit(1)
  return row ?? null
}

async function shouldEmailNotify(userId: string, eventType: (typeof notificationPreferences.$inferInsert)['eventType']): Promise<boolean> {
  const [pref] = await db
    .select({ emailEnabled: notificationPreferences.emailEnabled })
    .from(notificationPreferences)
    .where(and(eq(notificationPreferences.userId, userId), eq(notificationPreferences.eventType, eventType)))
  return !pref || pref.emailEnabled !== false
}

async function fireBadgeNotification(
  userId: string,
  badgeName: string,
  badgeEmoji: string | null,
  workspaceSlug: string,
  workspaceName: string,
  note: string | null | undefined,
): Promise<void> {
  const emoji = badgeEmoji || '🏅'

  await createNotification({
    userId,
    type: 'badge_earned',
    title: `${emoji} You earned the "${badgeName}" badge!`,
    body: note || undefined,
    data: { badgeName, badgeEmoji: emoji, workspaceSlug },
  })

  if (await shouldEmailNotify(userId, 'badge_earned')) {
    const [user] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1)
    if (user?.email) {
      sendBadgeEarnedEmail({
        recipientEmail: user.email,
        badgeName,
        badgeEmoji: emoji,
        workspaceName,
        workspaceSlug,
        note: note ?? undefined,
      }).catch(console.error)
    }
  }
}

async function fireLevelUpNotification(
  workspaceId: string,
  memberId: string,
  level: number,
  levelName: string,
): Promise<void> {
  const memberUser = await resolveUserForMember(memberId)
  if (!memberUser) return

  const [ws] = await db
    .select({ slug: workspaces.slug, name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1)
  if (!ws) return

  await createNotification({
    userId: memberUser.userId,
    type: 'level_up',
    title: `⬆️ You leveled up to ${levelName}!`,
    body: `You've reached level ${level}. Keep up the great work!`,
    data: { level, levelName, workspaceSlug: ws.slug },
  })

  if (await shouldEmailNotify(memberUser.userId, 'level_up')) {
    sendLevelUpEmail({
      recipientEmail: memberUser.email,
      levelName,
      level,
      workspaceName: ws.name,
      workspaceSlug: ws.slug,
    }).catch(console.error)
  }
}
