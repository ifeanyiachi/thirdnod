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
  computeEngagementForMembers,
  detectDeclinesForMembers,
  type EngagementResult,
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
    .select({ id: workspaces.id, name: workspaces.name, engagementWeights: workspaces.engagementWeights })
    .from(workspaces)
    .where(eq(workspaces.subscriptionStatus, 'active'))

  let totalSnapshots = 0

  for (const ws of activeWorkspaces) {
    const members = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        lastActivityAt: workspaceMembers.lastActivityAt,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, ws.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    console.log(`\nWorkspace "${ws.name}" — ${members.length} active members`)

    let latestResults = new Map<string, EngagementResult>()

    for (const week of weeks) {
      const weekStart = formatDate(week)
      const weekEnd = new Date(week)
      weekEnd.setUTCDate(weekEnd.getUTCDate() + 7)

      const engagementByMember = await computeEngagementForMembers(
        members.map((member) => ({
          memberId: member.memberId,
          userId: member.userId,
          workspaceId: ws.id,
          lastActivityAt: member.lastActivityAt,
        })),
        weekEnd,
        ws.engagementWeights,
      )
      const declineByMember = await detectDeclinesForMembers(
        members.map((member) => member.memberId),
        new Map(Array.from(engagementByMember.entries()).map(([memberId, result]) => [memberId, result.engagementScore])),
        weekEnd,
      )
      latestResults = engagementByMember

      for (const member of members) {
        const result = engagementByMember.get(member.memberId)
        if (!result) continue
        const declineFlag = declineByMember.get(member.memberId) ?? null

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
      const result = latestResults.get(member.memberId)
      if (!result) continue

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
