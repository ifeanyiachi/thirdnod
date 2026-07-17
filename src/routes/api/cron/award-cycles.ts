import { createFileRoute } from '@tanstack/react-router'
import { and, eq, lt, gte, ne, sql, count, desc } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  awardPrograms,
  awardProgramCycles,
  awardProgramJudges,
  awardNominations,
  awardNominationVotes,
  workspaceMembers,
  notifications,
} from '@/lib/db/schema'
import { createNotification } from '@/lib/notification.functions'

export const Route = createFileRoute('/api/cron/award-cycles')({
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
          const result = await processAwardCycles()
          return Response.json(result)
        } catch (error) {
          console.error('Award cycles cron failed:', error)
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    },
  },
})

async function processAwardCycles() {
  const now = new Date()
  const stats = {
    nominationsTransitioned: 0,
    votingClosed: 0,
    tiesNotified: 0,
    zeroNominationsNotified: 0,
    voteReminders: 0,
  }

  // 1. Handle expired nomination periods
  const expiredNominations = await db
    .select({
      cycleId: awardProgramCycles.id,
      programId: awardProgramCycles.programId,
    })
    .from(awardProgramCycles)
    .innerJoin(awardPrograms, eq(awardProgramCycles.programId, awardPrograms.id))
    .where(
      and(
        eq(awardProgramCycles.status, 'nominations_open'),
        lt(awardProgramCycles.nominationEndDate, now),
        eq(awardPrograms.status, 'active'),
      ),
    )

  for (const cycle of expiredNominations) {
    await handleExpiredNominations(cycle.cycleId, cycle.programId, stats)
  }

  // 2. Handle expired voting periods
  const expiredVoting = await db
    .select({
      cycleId: awardProgramCycles.id,
      programId: awardProgramCycles.programId,
    })
    .from(awardProgramCycles)
    .innerJoin(awardPrograms, eq(awardProgramCycles.programId, awardPrograms.id))
    .where(
      and(
        eq(awardProgramCycles.status, 'voting_open'),
        sql`${awardProgramCycles.votingEndDate} IS NOT NULL`,
        lt(awardProgramCycles.votingEndDate, now),
        eq(awardPrograms.status, 'active'),
      ),
    )

  for (const cycle of expiredVoting) {
    await handleExpiredVoting(cycle.cycleId, cycle.programId, stats)
  }

  // 3. Vote reminders (24h before voting deadline)
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  const votingEndingSoon = await db
    .select({
      cycleId: awardProgramCycles.id,
      programId: awardProgramCycles.programId,
    })
    .from(awardProgramCycles)
    .innerJoin(awardPrograms, eq(awardProgramCycles.programId, awardPrograms.id))
    .where(
      and(
        eq(awardProgramCycles.status, 'voting_open'),
        sql`${awardProgramCycles.votingEndDate} IS NOT NULL`,
        lt(awardProgramCycles.votingEndDate, tomorrow),
        gte(awardProgramCycles.votingEndDate, now),
        eq(awardPrograms.status, 'active'),
      ),
    )

  for (const cycle of votingEndingSoon) {
    await sendVoteReminders(cycle.cycleId, cycle.programId, stats)
  }

  return { ...stats, processedAt: now.toISOString() }
}

async function handleExpiredNominations(
  cycleId: string,
  programId: string,
  stats: { nominationsTransitioned: number; zeroNominationsNotified: number },
) {
  const [program] = await db
    .select()
    .from(awardPrograms)
    .where(eq(awardPrograms.id, programId))
    .limit(1)

  if (!program) return

  const [nomCount] = await db
    .select({ count: count() })
    .from(awardNominations)
    .where(eq(awardNominations.cycleId, cycleId))

  const totalNoms = nomCount?.count ?? 0

  // Zero nominations: notify admin, keep cycle open
  if (totalNoms === 0) {
    await notifyAdmins(
      program.workspaceId,
      'nominations_open',
      `${program.name}: No Nominations`,
      `The nomination period for ${program.name} has ended with zero nominations. Consider extending the deadline or archiving the cycle.`,
      { programId, cycleId, programName: program.name },
    )
    stats.zeroNominationsNotified++
    return
  }

  if (program.selectionMode === 'open_vote') {
    // Need at least 2 nominations for voting
    if (totalNoms < 2) {
      await notifyAdmins(
        program.workspaceId,
        'nominations_open',
        `${program.name}: Too Few Nominations`,
        `The nomination period for ${program.name} ended with only ${totalNoms} nomination. At least 2 are needed to start voting. Consider extending the deadline.`,
        { programId, cycleId, programName: program.name },
      )
      stats.zeroNominationsNotified++
      return
    }

    // Transition to voting
    const votingEnd = program.currentCycleId ? await getPresetVotingEnd(cycleId) : null
    await db
      .update(awardProgramCycles)
      .set({
        status: 'voting_open',
        votingStartDate: new Date(),
        votingEndDate: votingEnd,
        updatedAt: new Date(),
      })
      .where(eq(awardProgramCycles.id, cycleId))

    // Notify all workspace members
    const members = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, program.workspaceId),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    for (const m of members) {
      createNotification({
        userId: m.userId,
        type: 'voting_open',
        title: 'Voting Open',
        body: `Voting is now open for ${program.name}. Cast your vote!`,
        data: { programId, cycleId, programName: program.name },
      }).catch(console.error)
    }

    stats.nominationsTransitioned++
  } else {
    // Judge panel: transition to judging
    const [judgeCount] = await db
      .select({ count: count() })
      .from(awardProgramJudges)
      .where(eq(awardProgramJudges.cycleId, cycleId))

    if ((judgeCount?.count ?? 0) < 1) {
      await notifyAdmins(
        program.workspaceId,
        'nominations_open',
        `${program.name}: No Judges Assigned`,
        `The nomination period for ${program.name} has ended but no judges are assigned. Please assign judges before the judging phase can begin.`,
        { programId, cycleId, programName: program.name },
      )
      stats.zeroNominationsNotified++
      return
    }

    await db
      .update(awardProgramCycles)
      .set({ status: 'judging', updatedAt: new Date() })
      .where(eq(awardProgramCycles.id, cycleId))

    stats.nominationsTransitioned++
  }
}

async function handleExpiredVoting(
  cycleId: string,
  programId: string,
  stats: { votingClosed: number; tiesNotified: number },
) {
  const [program] = await db
    .select()
    .from(awardPrograms)
    .where(eq(awardPrograms.id, programId))
    .limit(1)

  if (!program) return

  // Count votes per nominee
  const votesByNominee = await db
    .select({
      nomineeMemberId: awardNominations.nomineeMemberId,
      votes: count(),
    })
    .from(awardNominationVotes)
    .innerJoin(awardNominations, eq(awardNominationVotes.nominationId, awardNominations.id))
    .where(eq(awardNominations.cycleId, cycleId))
    .groupBy(awardNominations.nomineeMemberId)
    .orderBy(desc(count()))

  if (votesByNominee.length === 0) {
    // No votes cast — notify admin
    await notifyAdmins(
      program.workspaceId,
      'voting_open',
      `${program.name}: No Votes Cast`,
      `The voting period for ${program.name} ended with no votes. Please select a winner manually or extend the deadline.`,
      { programId, cycleId, programName: program.name },
    )
    stats.tiesNotified++
    return
  }

  // Check for tie
  if (
    votesByNominee.length > 1 &&
    votesByNominee[0].votes === votesByNominee[1].votes
  ) {
    // Tie — notify admin to break it
    await notifyAdmins(
      program.workspaceId,
      'voting_open',
      `${program.name}: Vote Tie`,
      `The voting period for ${program.name} ended in a tie. Please select a winner manually.`,
      { programId, cycleId, programName: program.name },
    )
    stats.tiesNotified++
    return
  }

  // Clear winner — auto-close
  const winnerMemberId = votesByNominee[0].nomineeMemberId

  await db
    .update(awardNominations)
    .set({ status: 'winner', updatedAt: new Date() })
    .where(
      and(
        eq(awardNominations.cycleId, cycleId),
        eq(awardNominations.nomineeMemberId, winnerMemberId),
      ),
    )

  await db
    .update(awardNominations)
    .set({ status: 'rejected', updatedAt: new Date() })
    .where(
      and(
        eq(awardNominations.cycleId, cycleId),
        ne(awardNominations.nomineeMemberId, winnerMemberId),
      ),
    )

  await db
    .update(awardProgramCycles)
    .set({
      winnerId: winnerMemberId,
      status: 'completed',
      updatedAt: new Date(),
    })
    .where(eq(awardProgramCycles.id, cycleId))

  // Notify admin to announce
  await notifyAdmins(
    program.workspaceId,
    'award_winner',
    `${program.name}: Winner Selected`,
    `Voting for ${program.name} has concluded. A winner has been automatically selected. Visit the program to announce the winner.`,
    { programId, cycleId, programName: program.name },
  )

  stats.votingClosed++
}

async function sendVoteReminders(
  cycleId: string,
  programId: string,
  stats: { voteReminders: number },
) {
  const [program] = await db
    .select()
    .from(awardPrograms)
    .where(eq(awardPrograms.id, programId))
    .limit(1)

  if (!program) return

  // Find members who haven't voted yet
  const allMembers = await db
    .select({ id: workspaceMembers.id, userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, program.workspaceId),
        eq(workspaceMembers.status, 'active'),
      ),
    )

  const voterIds = new Set(
    (
      await db
        .select({ memberId: awardNominationVotes.voterMemberId })
        .from(awardNominationVotes)
        .innerJoin(awardNominations, eq(awardNominationVotes.nominationId, awardNominations.id))
        .where(eq(awardNominations.cycleId, cycleId))
    ).map((v) => v.memberId),
  )

  for (const m of allMembers) {
    if (voterIds.has(m.id)) continue

    // Frequency cap: only send once per cycle
    const [existing] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, m.userId),
          eq(notifications.type, 'vote_reminder'),
          sql`(${notifications.data}->>'cycleId')::text = ${cycleId}`,
        ),
      )
      .limit(1)

    if (existing) continue

    createNotification({
      userId: m.userId,
      type: 'vote_reminder',
      title: 'Voting Ends Soon',
      body: `Don't forget to vote for ${program.name}! Voting closes in less than 24 hours.`,
      data: { programId, cycleId, programName: program.name },
    }).catch(console.error)

    stats.voteReminders++
  }
}

type NotificationType = (typeof notifications.$inferInsert)['type']

async function notifyAdmins(
  workspaceId: string,
  type: NotificationType,
  title: string,
  body: string,
  data: Record<string, unknown>,
) {
  const admins = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.role, 'workspace_admin'),
        eq(workspaceMembers.status, 'active'),
      ),
    )

  for (const admin of admins) {
    createNotification({
      userId: admin.userId,
      type,
      title,
      body,
      data: { ...data, workspaceId },
    }).catch(console.error)
  }
}

async function getPresetVotingEnd(cycleId: string): Promise<Date | null> {
  const [cycle] = await db
    .select({ votingEndDate: awardProgramCycles.votingEndDate })
    .from(awardProgramCycles)
    .where(eq(awardProgramCycles.id, cycleId))
    .limit(1)

  return cycle?.votingEndDate ?? null
}
