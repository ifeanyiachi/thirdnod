import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import { expireGiftLinks } from '@/lib/gift-link.functions'

export const Route = createFileRoute('/api/cron/gift-link-expiry')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await expireGiftLinks()
        return Response.json({ ...result, timestamp: new Date().toISOString() })
      },
    },
  },
})
