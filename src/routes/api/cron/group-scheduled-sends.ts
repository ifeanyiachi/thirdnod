import { createFileRoute } from '@tanstack/react-router'
import { and, eq, isNotNull, lte } from 'drizzle-orm'
import { db } from '@/lib/db'
import { groupNods, users } from '@/lib/db/schema'
import { countSendableCards, publishGroup } from '@/lib/services/group-send'

// Group card redo Phase 5: publishes cards whose scheduled send time has come.
// Runs every 5 minutes on cron-job.org (scripts/cronjob-jobs.ts).
export const Route = createFileRoute('/api/cron/group-scheduled-sends')({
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
          return Response.json(await processScheduledSends())
        } catch (error) {
          console.error('Group scheduled-send cron failed:', error)
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    },
  },
})

async function processScheduledSends() {
  const now = new Date()
  const due = await db
    .select({ id: groupNods.id, organizerName: users.name })
    .from(groupNods)
    .innerJoin(users, eq(users.id, groupNods.organizerId))
    .where(
      and(eq(groupNods.status, 'draft'), isNotNull(groupNods.scheduledPublishAt), lte(groupNods.scheduledPublishAt, now)),
    )

  let sent = 0
  let skipped = 0
  for (const group of due) {
    // Every card was removed after scheduling: don't send an empty card. Clear
    // the schedule so the organizer sees it's no longer set, and move on.
    if ((await countSendableCards(group.id)) === 0) {
      await db.update(groupNods).set({ scheduledPublishAt: null, updatedAt: now }).where(eq(groupNods.id, group.id))
      skipped++
      continue
    }
    // Scheduling always delivers by email (see sendProblem).
    if (await publishGroup(group.id, { organizerName: group.organizerName, emailRecipient: true, dueBy: now })) sent++
    else skipped++
  }

  return { due: due.length, sent, skipped }
}
