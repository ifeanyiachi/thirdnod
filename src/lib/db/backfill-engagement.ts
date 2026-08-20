/**
 * One-time backfill script: compute engagement snapshots for the last 12 weeks.
 * Run via: pnpm tsx --env-file=.env src/lib/db/backfill-engagement.ts
 */
import { eq, and } from 'drizzle-orm'
import { db } from './index'
import {
  workspaces,
  workspaceMembers,
  memberActivitySnapshots,
} from './schema'
import {
  computeEngagementForMember,
  detectDecline,
} from '../services/engagement'

function getMonday(date: Date): Date {
  const d = new Date(date)
  const day = d.getUTCDay()
  const diff = day === 0 ? 6 : day - 1
  d.setUTCDate(d.getUTCDate() - diff)
  d.setUTCHours(0, 0, 0, 0)
  return d
}

function formatDate(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${dd}`
}

async function backfill() {
  const now = new Date()
  const currentMonday = getMonday(now)

  const weeks: Date[] = []
  for (let i = 12; i >= 1; i--) {
    const weekDate = new Date(currentMonday)
    weekDate.setUTCDate(weekDate.getUTCDate() - i * 7)
    weeks.push(weekDate)
  }

  console.log(`Backfilling ${weeks.length} weeks: ${formatDate(weeks[0]!)} → ${formatDate(weeks[weeks.length - 1]!)}`)

  const activeWorkspaces = await db
    .select({ id: workspaces.id, name: workspaces.name })
    .from(workspaces)
    .where(eq(workspaces.subscriptionStatus, 'active'))

  let totalSnapshots = 0

  for (const ws of activeWorkspaces) {
    const members = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, ws.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    console.log(`\nWorkspace "${ws.name}" — ${members.length} active members`)

    for (const week of weeks) {
      const weekStart = formatDate(week)
      const weekEnd = new Date(week)
      weekEnd.setUTCDate(weekEnd.getUTCDate() + 7)

      for (const member of members) {
        const result = await computeEngagementForMember(
          member.memberId,
          member.userId,
          ws.id,
          weekEnd,
        )

        const declineFlag = await detectDecline(member.memberId, result.engagementScore)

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

        totalSnapshots++
      }

      process.stdout.write('.')
    }

    // Update cached columns on workspace_members with latest week's data
    for (const member of members) {
      const lastWeek = weeks[weeks.length - 1]!
      const lastWeekEnd = new Date(lastWeek)
      lastWeekEnd.setUTCDate(lastWeekEnd.getUTCDate() + 7)

      const result = await computeEngagementForMember(
        member.memberId,
        member.userId,
        ws.id,
        lastWeekEnd,
      )

      await db
        .update(workspaceMembers)
        .set({
          lastEngagementScore: String(result.engagementScore),
          lastEngagementTier: result.engagementTier,
        })
        .where(eq(workspaceMembers.id, member.memberId))
    }
  }

  console.log(`\n\nDone! Created ${totalSnapshots} snapshots across ${activeWorkspaces.length} workspaces.`)
  process.exit(0)
}

backfill().catch((err) => {
  console.error('Backfill failed:', err)
  process.exit(1)
})
