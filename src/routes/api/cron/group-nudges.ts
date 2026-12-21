import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import { processGroupNudges } from '@/lib/services/group-nudges'

// Daily backup for the group_nudge events that process-queue runs
// (src/lib/services/group-nudges.ts); on cron-job.org (scripts/cronjob-jobs.ts).
export const Route = createFileRoute('/api/cron/group-nudges')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        try {
          const result = await processGroupNudges()
          return Response.json(result)
        } catch (error) {
          console.error('Group nudge cron failed:', error)
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    },
  },
})
