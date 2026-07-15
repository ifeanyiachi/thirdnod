import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { workspaceSpotlightSettings } from '@/lib/db/schema'
import { sql } from 'drizzle-orm'

export const Route = createFileRoute('/api/cron/spotlight-budget-reset')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await resetMonthlyBudgets()
        return Response.json(result)
      },
    },
  },
})

async function resetMonthlyBudgets() {
  const now = new Date()

  const updated = await db
    .update(workspaceSpotlightSettings)
    .set({
      monthlySpotlightBudgetUsed: 0,
      budgetPeriodStart: now,
      updatedAt: now,
    })
    .where(sql`${workspaceSpotlightSettings.monthlySpotlightBudget} IS NOT NULL`)
    .returning({ id: workspaceSpotlightSettings.id })

  return { reset: updated.length, timestamp: now.toISOString() }
}
