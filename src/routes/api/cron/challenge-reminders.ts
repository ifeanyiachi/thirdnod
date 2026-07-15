import { createFileRoute } from '@tanstack/react-router'
import { and, eq, gte, lte, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  challenges,
  challengeParticipants,
  challengeTeams,
  challengeTeamMembers,
  workspaceMembers,
  workspaces,
  notifications,
} from '@/lib/db/schema'
import { createNotification } from '@/lib/notification.functions'

export const Route = createFileRoute('/api/cron/challenge-reminders')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const cronSecret = process.env.CRON_SECRET
        if (cronSecret) {
          const authHeader = request.headers.get('authorization')
          if (authHeader !== `Bearer ${cronSecret}`) {
            return new Response('Unauthorized', { status: 401 })
          }
        }

        try {
          const result = await processChallengeReminders()
          return Response.json(result)
        } catch (error) {
          console.error('Challenge reminders cron failed:', error)
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    },
  },
})

async function processChallengeReminders() {
  const now = new Date()
  let startingSoonSent = 0
  let endingSoonSent = 0
  let teamStandingsSent = 0

  // ── Starting Soon (24h before startDate) ────────────────────────────
  const tomorrow = new Date(now)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const dayAfterTomorrow = new Date(now)
  dayAfterTomorrow.setDate(dayAfterTomorrow.getDate() + 2)

  const startingSoon = await db
    .select({
      id: challenges.id,
      name: challenges.name,
      workspaceId: challenges.workspaceId,
      challengeType: challenges.challengeType,
      departmentFilter: challenges.departmentFilter,
    })
    .from(challenges)
    .where(
      and(
        eq(challenges.status, 'active'),
        gte(challenges.startDate, tomorrow),
        lte(challenges.startDate, dayAfterTomorrow),
      ),
    )

  for (const challenge of startingSoon) {
    const [ws] = await db
      .select({ slug: workspaces.slug })
      .from(workspaces)
      .where(eq(workspaces.id, challenge.workspaceId))
      .limit(1)

    if (!ws) continue

    const memberConditions = [
      eq(workspaceMembers.workspaceId, challenge.workspaceId),
      eq(workspaceMembers.status, 'active'),
    ]

    if (challenge.departmentFilter && challenge.departmentFilter.length > 0) {
      memberConditions.push(
        sql`${workspaceMembers.department} IN (${sql.join(
          challenge.departmentFilter.map((d) => sql`${d}`),
          sql`, `,
        )})`,
      )
    }

    const members = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(and(...memberConditions))

    for (const m of members) {
      const [recent] = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, m.userId),
            eq(notifications.type, 'challenge_starting_soon'),
            sql`(${notifications.data}->>'challengeId')::text = ${challenge.id}`,
          ),
        )
        .limit(1)

      if (recent) continue

      createNotification({
        userId: m.userId,
        type: 'challenge_starting_soon',
        title: `Challenge starting soon: ${challenge.name}`,
        body: `"${challenge.name}" starts tomorrow. Join now so you don't miss out!`,
        data: { challengeId: challenge.id, workspaceSlug: ws.slug },
      }).catch(console.error)

      startingSoonSent++
    }
  }

  // ── Ending Soon (48h before endDate) ────────────────────────────────
  const twoDaysOut = new Date(now)
  twoDaysOut.setDate(twoDaysOut.getDate() + 2)
  const threeDaysOut = new Date(now)
  threeDaysOut.setDate(threeDaysOut.getDate() + 3)

  const endingSoon = await db
    .select({
      id: challenges.id,
      name: challenges.name,
      workspaceId: challenges.workspaceId,
    })
    .from(challenges)
    .where(
      and(
        eq(challenges.status, 'active'),
        gte(challenges.endDate, twoDaysOut),
        lte(challenges.endDate, threeDaysOut),
      ),
    )

  for (const challenge of endingSoon) {
    const [ws] = await db
      .select({ slug: workspaces.slug })
      .from(workspaces)
      .where(eq(workspaces.id, challenge.workspaceId))
      .limit(1)

    if (!ws) continue

    const activeParticipants = await db
      .select({ userId: workspaceMembers.userId })
      .from(challengeParticipants)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, challengeParticipants.memberId))
      .where(
        and(
          eq(challengeParticipants.challengeId, challenge.id),
          eq(challengeParticipants.status, 'active'),
        ),
      )

    for (const p of activeParticipants) {
      const [recent] = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, p.userId),
            eq(notifications.type, 'challenge_ending_soon'),
            sql`(${notifications.data}->>'challengeId')::text = ${challenge.id}`,
          ),
        )
        .limit(1)

      if (recent) continue

      createNotification({
        userId: p.userId,
        type: 'challenge_ending_soon',
        title: `Challenge ending soon: ${challenge.name}`,
        body: `"${challenge.name}" ends in 2 days. Keep pushing to reach your goal!`,
        data: { challengeId: challenge.id, workspaceSlug: ws.slug },
      }).catch(console.error)

      endingSoonSent++
    }
  }

  // ── Team Standings (weekly on Monday) ───────────────────────────────
  const isMonday = now.getUTCDay() === 1

  if (isMonday) {
    const teamChallenges = await db
      .select({
        id: challenges.id,
        name: challenges.name,
        workspaceId: challenges.workspaceId,
      })
      .from(challenges)
      .where(
        and(
          eq(challenges.status, 'active'),
          eq(challenges.challengeType, 'team'),
        ),
      )

    for (const challenge of teamChallenges) {
      const [ws] = await db
        .select({ slug: workspaces.slug })
        .from(workspaces)
        .where(eq(workspaces.id, challenge.workspaceId))
        .limit(1)

      if (!ws) continue

      const teams = await db
        .select({
          id: challengeTeams.id,
          teamName: challengeTeams.teamName,
          totalProgress: challengeTeams.totalProgress,
        })
        .from(challengeTeams)
        .where(eq(challengeTeams.challengeId, challenge.id))
        .orderBy(sql`${challengeTeams.totalProgress} DESC`)
        .limit(5)

      if (teams.length < 2) continue

      const standingsSummary = teams
        .slice(0, 3)
        .map((t, i) => `${i + 1}. ${t.teamName} (${t.totalProgress})`)
        .join(', ')

      const allTeamMembers = await db
        .select({ userId: workspaceMembers.userId })
        .from(challengeTeamMembers)
        .innerJoin(workspaceMembers, eq(workspaceMembers.id, challengeTeamMembers.memberId))
        .innerJoin(
          challengeTeams,
          eq(challengeTeams.id, challengeTeamMembers.challengeTeamId),
        )
        .where(eq(challengeTeams.challengeId, challenge.id))

      for (const m of allTeamMembers) {
        const [recent] = await db
          .select({ id: notifications.id })
          .from(notifications)
          .where(
            and(
              eq(notifications.userId, m.userId),
              eq(notifications.type, 'challenge_team_standings'),
              sql`(${notifications.data}->>'challengeId')::text = ${challenge.id}`,
              sql`${notifications.createdAt} > now() - interval '6 days'`,
            ),
          )
          .limit(1)

        if (recent) continue

        createNotification({
          userId: m.userId,
          type: 'challenge_team_standings',
          title: `Weekly standings: ${challenge.name}`,
          body: `Team leaderboard: ${standingsSummary}`,
          data: { challengeId: challenge.id, workspaceSlug: ws.slug },
        }).catch(console.error)

        teamStandingsSent++
      }
    }
  }

  return {
    startingSoonSent,
    endingSoonSent,
    teamStandingsSent,
    processedAt: now.toISOString(),
  }
}
