import { createFileRoute } from '@tanstack/react-router'
import { and, eq, sql } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  workspaces,
  workspaceMembers,
  users,
  notifications,
  memberActivitySnapshots,
} from '@/lib/db/schema'
import { createNotification } from '@/lib/notification.functions'
import {
  sendWeeklyEngagementDigestEmail,
  sendRecognitionGapNudgeEmail,
} from '@/lib/services/email-dispatch'

export const Route = createFileRoute('/api/cron/manager-nudges')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        try {
          const result = await processManagerNudges()
          return Response.json(result)
        } catch (error) {
          console.error('Manager nudges cron failed:', error)
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    },
  },
})

async function processManagerNudges() {
  const now = new Date()
  const todayStr = now.toISOString().split('T')[0]!

  const stats = {
    weeklySummariesSent: 0,
    gapNudgesSent: 0,
    managersProcessed: 0,
    processedAt: todayStr,
  }

  const activeWorkspaces = await db
    .select({ id: workspaces.id, name: workspaces.name, slug: workspaces.slug })
    .from(workspaces)
    .where(eq(workspaces.subscriptionStatus, 'active'))

  for (const ws of activeWorkspaces) {
    const managers = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, ws.id),
          eq(workspaceMembers.status, 'active'),
          sql`${workspaceMembers.role} in ('workspace_admin', 'manager', 'team_lead')`,
        ),
      )

    for (const manager of managers) {
      const directReports = await db
        .select({
          memberId: workspaceMembers.id,
          userId: workspaceMembers.userId,
        })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.managerMemberId, manager.memberId),
            eq(workspaceMembers.status, 'active'),
          ),
        )

      if (directReports.length === 0) continue

      stats.managersProcessed++

      const [managerUser] = await db
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, manager.userId))
        .limit(1)

      if (!managerUser) continue

      // ── Compute team engagement scores ─────────────────────────
      const reportIds = directReports.map((r) => r.memberId)

      const currentScores = await db
        .select({
          memberId: memberActivitySnapshots.memberId,
          score: memberActivitySnapshots.engagementScore,
          weekStart: memberActivitySnapshots.weekStart,
        })
        .from(memberActivitySnapshots)
        .where(
          and(
            eq(memberActivitySnapshots.workspaceId, ws.id),
            sql`${memberActivitySnapshots.memberId} = any(${reportIds})`,
            sql`${memberActivitySnapshots.weekStart} >= (current_date - interval '7 days')::date`,
          ),
        )

      const priorScores = await db
        .select({
          memberId: memberActivitySnapshots.memberId,
          score: memberActivitySnapshots.engagementScore,
        })
        .from(memberActivitySnapshots)
        .where(
          and(
            eq(memberActivitySnapshots.workspaceId, ws.id),
            sql`${memberActivitySnapshots.memberId} = any(${reportIds})`,
            sql`${memberActivitySnapshots.weekStart} >= (current_date - interval '14 days')::date`,
            sql`${memberActivitySnapshots.weekStart} < (current_date - interval '7 days')::date`,
          ),
        )

      const currentAvg =
        currentScores.length > 0
          ? currentScores.reduce((sum, s) => sum + Number(s.score ?? 0), 0) / currentScores.length
          : 0
      const priorAvg =
        priorScores.length > 0
          ? priorScores.reduce((sum, s) => sum + Number(s.score ?? 0), 0) / priorScores.length
          : 0
      const scoreDelta = currentAvg - priorAvg

      // ── Identify recognition gaps (>14 days) ───────────────────
      const gaps: Array<{ userId: string; memberId: string; name: string; daysSince: number }> = []

      for (const report of directReports) {
        const lastNodResult = await db.execute<{ last_nod_at: string | null }>(sql`
          select max(n.published_at) as last_nod_at
          from nods n
          where n.workspace_id = ${ws.id}
            and n.sender_id = ${manager.userId}
            and n.published_at is not null
            and exists (
              select 1 from nod_recipients nr
              where nr.nod_id = n.id and nr.user_id = ${report.userId}
            )
        `)

        const lastNodAt = lastNodResult.rows[0]?.last_nod_at
        const daysSince = lastNodAt
          ? Math.floor((now.getTime() - new Date(lastNodAt).getTime()) / 86400000)
          : 999

        if (daysSince > 14) {
          const [reportUser] = await db
            .select({
              name: sql<string>`coalesce(${users.displayName}, ${users.name}, 'Team member')`,
            })
            .from(users)
            .where(eq(users.id, report.userId))
            .limit(1)

          gaps.push({
            userId: report.userId,
            memberId: report.memberId,
            name: reportUser?.name ?? 'Team member',
            daysSince,
          })
        }
      }

      // ── Send weekly summary notification ───────────────────────
      const [recentWeeklySummary] = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, manager.userId),
            eq(notifications.type, 'team_engagement_weekly'),
            sql`${notifications.createdAt} > now() - interval '6 days'`,
          ),
        )
        .limit(1)

      if (!recentWeeklySummary) {
        const gapSuffix = gaps.length > 0
          ? ` ${gaps.length} member${gaps.length > 1 ? 's' : ''} need${gaps.length === 1 ? 's' : ''} recognition.`
          : ''

        await createNotification({
          userId: manager.userId,
          type: 'team_engagement_weekly',
          title: `📊 Weekly team engagement: avg score ${currentAvg.toFixed(0)}`,
          body: `Your team of ${directReports.length} has an average engagement score of ${currentAvg.toFixed(0)} (${scoreDelta >= 0 ? '+' : ''}${scoreDelta.toFixed(1)} from last week).${gapSuffix}`,
          data: { workspaceSlug: ws.slug, navigateTo: 'insights' },
        })

        sendWeeklyEngagementDigestEmail({
          recipientEmail: managerUser.email,
          recipientName: managerUser.name ?? 'there',
          workspaceName: ws.name,
          workspaceSlug: ws.slug,
          teamSize: directReports.length,
          avgScore: currentAvg,
          scoreDelta,
          gapCount: gaps.length,
        }).catch(console.error)

        stats.weeklySummariesSent++
      }

      // ── Send recognition gap nudges ────────────────────────────
      for (const gap of gaps) {
        const [recentGapNudge] = await db
          .select({ id: notifications.id })
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, manager.userId),
              eq(notifications.type, 'recognition_gap_nudge'),
              sql`${notifications.createdAt} > now() - interval '7 days'`,
              sql`${notifications.data}->>'memberId' = ${gap.memberId}`,
            ),
          )
          .limit(1)

        if (recentGapNudge) continue

        await createNotification({
          userId: manager.userId,
          type: 'recognition_gap_nudge',
          title: `👋 You haven't recognized ${gap.name} in ${gap.daysSince} days`,
          body: `A quick shoutout can go a long way. Send a nod to ${gap.name}!`,
          data: {
            workspaceSlug: ws.slug,
            memberId: gap.memberId,
            navigateTo: 'my-team',
          },
        })

        sendRecognitionGapNudgeEmail({
          recipientEmail: managerUser.email,
          recipientName: managerUser.name ?? 'there',
          memberName: gap.name,
          daysSince: gap.daysSince,
          workspaceName: ws.name,
          workspaceSlug: ws.slug,
        }).catch(console.error)

        stats.gapNudgesSent++
      }
    }
  }

  console.log(
    `[manager-nudges] Processed ${stats.managersProcessed} managers. ` +
    `Weekly summaries: ${stats.weeklySummariesSent}, Gap nudges: ${stats.gapNudgesSent}`,
  )

  return stats
}
