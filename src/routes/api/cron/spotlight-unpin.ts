import { createFileRoute } from '@tanstack/react-router'
import { sql, and, eq, isNull, lt } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { nods } from '@/lib/db/schema'

export const Route = createFileRoute('/api/cron/spotlight-unpin')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await unpinExpiredSpotlights()
        return Response.json(result)
      },
    },
  },
})

async function unpinExpiredSpotlights() {
  const now = new Date()

  const updated = await db
    .update(nods)
    .set({ pinnedUntil: null, updatedAt: now })
    .where(
      and(
        eq(nods.postType, 'spotlight'),
        sql`${nods.pinnedUntil} IS NOT NULL`,
        lt(nods.pinnedUntil, now),
        isNull(nods.deletedAt),
      ),
    )
    .returning({ id: nods.id })

  return { unpinned: updated.length, timestamp: now.toISOString() }
}
