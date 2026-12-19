import { createFileRoute } from '@tanstack/react-router'
import { and, eq, isNotNull, lte } from 'drizzle-orm'
import { db } from '@/lib/db'
import { groupNods } from '@/lib/db/schema'
import { sendScheduledGroup } from '@/lib/services/group-send'

// Group card redo Phase 5: publishes cards whose scheduled send time has come.
// Backup for the group_scheduled_send event that process-queue runs; on
// cron-job.org (scripts/cronjob-jobs.ts).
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
    .select({ id: groupNods.id })
    .from(groupNods)
    .where(
      and(eq(groupNods.status, 'draft'), isNotNull(groupNods.scheduledPublishAt), lte(groupNods.scheduledPublishAt, now)),
    )

  let sent = 0
  let skipped = 0
  for (const group of due) {
    if ((await sendScheduledGroup(group.id, now)) === 'sent') sent++
    else skipped++
  }

  return { due: due.length, sent, skipped }
}
