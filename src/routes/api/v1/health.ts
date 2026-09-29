import { createFileRoute } from '@tanstack/react-router'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { apiError, apiResponse, getRequestId } from '@/lib/api-v1'

export const Route = createFileRoute('/api/v1/health')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const requestId = getRequestId(request)
        try {
          await db.execute(sql`select 1`)
          return apiResponse({ status: 'ok', database: 'ok' }, requestId)
        } catch (error) {
          console.error('[api/v1/health]', { requestId, error })
          return apiError(503, 'INTERNAL_ERROR', 'Service unavailable', requestId)
        }
      },
    },
  },
})
