import { createFileRoute } from '@tanstack/react-router'
import { eq, and, gte, sql } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  workspaces,
  workspaceMembers,
  memberActivitySnapshots,
  notifications,
  users,
} from '@/lib/db/schema'
import {
  computeEngagementForMembers,
  detectDeclinesForMembers,
  type DeclineFlag,
} from '@/lib/services/engagement'

export const Route = createFileRoute('/api/cron/engagement-snapshots')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await processEngagementSnapshots()
        return Response.json(result)
      },
    },
  },
})

function getWeekStart(date: Date): string {
  const d = new Date(date)
  const day = d.getUTCDay()
  const diff = day === 0 ? 6 : day - 1
  d.setUTCDate(d.getUTCDate() - diff)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

async function processEngagementSnapshots() {
  const now = new Date()
  const weekStart = getWeekStart(now)

  const stats = {
    workspacesProcessed: 0,
    membersScored: 0,
    rapidDeclines: 0,
    sustainedDisengagements: 0,
    alertsSent: 0,
    teamAlertsSent: 0,
    timestamp: now.toISOString(),
    weekStart,
  }

  const activeWorkspaces = await db
    .select({ id: workspaces.id, slug: workspaces.slug, engagementWeights: workspaces.engagementWeights })
    .from(workspaces)
    .where(eq(workspaces.subscriptionStatus, 'active'))

  for (const ws of activeWorkspaces) {
    const members = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        managerMemberId: workspaceMembers.managerMemberId,
        lastActivityAt: workspaceMembers.lastActivityAt,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, ws.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    const flaggedMembers: Array<{
      memberId: string
      userId: string
      managerMemberId: string | null
      declineFlag: DeclineFlag
      score: number
    }> = []

    const engagementByMember = await computeEngagementForMembers(
      members.map((member) => ({
        memberId: member.memberId,
        userId: member.userId,
        workspaceId: ws.id,
        lastActivityAt: member.lastActivityAt,
      })),
      now,
      ws.engagementWeights,
    )
    const declineByMember = await detectDeclinesForMembers(
      members.map((member) => member.memberId),
      new Map(Array.from(engagementByMember.entries()).map(([memberId, result]) => [memberId, result.engagementScore])),
      now,
    )

    for (const member of members) {
      const result = engagementByMember.get(member.memberId)
      if (!result) continue
      const declineFlag = declineByMember.get(member.memberId) ?? null

      if (declineFlag === 'rapid_decline') stats.rapidDeclines++
      if (declineFlag === 'sustained_disengagement') stats.sustainedDisengagements++

      if (declineFlag && member.managerMemberId) {
        flaggedMembers.push({
          memberId: member.memberId,
          userId: member.userId,
          managerMemberId: member.managerMemberId,
          declineFlag,
          score: result.engagementScore,
        })
      }

      await db
        .insert(memberActivitySnapshots)
        .values({
          workspaceId: ws.id,
          memberId: member.memberId,
          weekStart,
          nodsSent: result.nodsSent,
          nodsReceived: result.nodsReceived,
          reactionsGiven: result.reactionsGiven,
          commentsGiven: result.commentsGiven,
          pointsGiven: result.pointsGiven,
          pointsReceived: result.pointsReceived,
          votesGiven: result.votesGiven,
          milestoneContributions: result.milestoneContributions,
          badgesEarned: result.badgesEarned,
          currentStreak: result.currentStreak,
          engagementScore: String(result.engagementScore),
          engagementTier: result.engagementTier,
          declineFlag,
        })
        .onConflictDoUpdate({
          target: [memberActivitySnapshots.memberId, memberActivitySnapshots.weekStart],
          set: {
            nodsSent: result.nodsSent,
            nodsReceived: result.nodsReceived,
            reactionsGiven: result.reactionsGiven,
            commentsGiven: result.commentsGiven,
            pointsGiven: result.pointsGiven,
            pointsReceived: result.pointsReceived,
            votesGiven: result.votesGiven,
            milestoneContributions: result.milestoneContributions,
            badgesEarned: result.badgesEarned,
            currentStreak: result.currentStreak,
            engagementScore: String(result.engagementScore),
            engagementTier: result.engagementTier,
            declineFlag,
          },
        })

      await db
        .update(workspaceMembers)
        .set({
          lastEngagementScore: String(result.engagementScore),
          lastEngagementTier: result.engagementTier,
        })
        .where(eq(workspaceMembers.id, member.memberId))

      stats.membersScored++
    }

    // ── Manager Decline Alerts ────────────────────────────────────────
    if (flaggedMembers.length > 0) {
      const alertResult = await sendManagerDeclineAlerts(
        flaggedMembers,
        ws.slug,
        now,
      )
      stats.alertsSent += alertResult.individualAlerts
      stats.teamAlertsSent += alertResult.teamAlerts
    }

    stats.workspacesProcessed++
  }

  console.log(
    `[engagement-snapshots] Processed ${stats.workspacesProcessed} workspaces, ${stats.membersScored} members. ` +
    `Rapid declines: ${stats.rapidDeclines}, Sustained disengagements: ${stats.sustainedDisengagements}. ` +
    `Alerts sent: ${stats.alertsSent}, Team alerts: ${stats.teamAlertsSent}`,
  )

  return stats
}

async function sendManagerDeclineAlerts(
  flaggedMembers: Array<{
    memberId: string
    userId: string
    managerMemberId: string | null
    declineFlag: DeclineFlag
    score: number
  }>,
  workspaceSlug: string,
  now: Date,
) {
  const result = { individualAlerts: 0, teamAlerts: 0 }
  const twoWeeksAgo = new Date(now)
  twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14)

  const byManager = new Map<string, typeof flaggedMembers>()
  for (const fm of flaggedMembers) {
    if (!fm.managerMemberId) continue
    const list = byManager.get(fm.managerMemberId) ?? []
    list.push(fm)
    byManager.set(fm.managerMemberId, list)
  }

  for (const [managerMemberId, reports] of byManager) {
    const [manager] = await db
      .select({
        userId: workspaceMembers.userId,
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, managerMemberId))
      .limit(1)

    if (!manager) continue

    // Per-member rate limiting: check for recent alerts about the same member
    for (const report of reports) {
      const [existing] = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, manager.userId),
            eq(notifications.type, 'engagement_decline_alert'),
            gte(notifications.createdAt, twoWeeksAgo),
            sql`${notifications.data}->>'memberId' = ${report.memberId}`,
          ),
        )
        .limit(1)

      if (existing) continue

      const [memberUser] = await db
        .select({
          name: sql<string>`coalesce(${users.displayName}, ${users.name}, 'A team member')`,
        })
        .from(users)
        .where(eq(users.id, report.userId))
        .limit(1)

      const memberName = memberUser?.name ?? 'A team member'
      const flagLabel = report.declineFlag === 'rapid_decline'
        ? 'rapid engagement decline'
        : 'sustained low engagement'

      await db.insert(notifications).values({
        userId: manager.userId,
        type: 'engagement_decline_alert',
        title: `${memberName} is showing ${flagLabel}`,
        body: `Their engagement score is ${report.score}. Consider a check-in or peer recognition nudge.`,
        data: {
          memberId: report.memberId,
          declineFlag: report.declineFlag,
          score: report.score,
          slug: workspaceSlug,
        },
      })

      result.individualAlerts++
    }

    // Team risk alert: if 3+ reports are flagged, send a summary to the manager
    if (reports.length >= 3) {
      const [existingTeamAlert] = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, manager.userId),
            eq(notifications.type, 'team_risk_alert'),
            gte(notifications.createdAt, twoWeeksAgo),
          ),
        )
        .limit(1)

      if (!existingTeamAlert) {
        await db.insert(notifications).values({
          userId: manager.userId,
          type: 'team_risk_alert',
          title: `${reports.length} team members are showing declining engagement`,
          body: 'Multiple members on your team have engagement flags. Review the Turnover & Engagement section in Insights.',
          data: {
            memberIds: reports.map((r) => r.memberId),
            slug: workspaceSlug,
          },
        })

        result.teamAlerts++
      }
    }
  }

  return result
}
