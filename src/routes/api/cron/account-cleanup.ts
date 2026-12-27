import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import { cleanUpDeletedAccounts } from '@/lib/services/account-cleanup'

export const Route = createFileRoute('/api/cron/account-cleanup')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) return new Response('Unauthorized', { status: 401 })
        const result = await cleanUpDeletedAccounts()
        return Response.json(result, { status: result.failed ? 500 : 200 })
      },
    },
  },
})
