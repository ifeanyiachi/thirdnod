import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import '@/lib/event-handlers'
import { processEventQueue } from '@/lib/event-queue'

export const Route = createFileRoute('/api/cron/process-queue')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await processEventQueue()
        return Response.json({ ...result, timestamp: new Date().toISOString() })
      },
    },
  },
})
