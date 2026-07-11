import { createFileRoute } from '@tanstack/react-router'
import { eq, sql, and, inArray } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import { workspaces, workspaceMembers, pointsTransactions } from '@/lib/db/schema'

export const Route = createFileRoute('/api/cron/points')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await grantAllowances()
        return Response.json(result)
      },
    },
  },
})

async function grantAllowances() {
  const now = new Date()
  let workspacesUpdated = 0
  let membersUpdated = 0

  const activeWorkspaces = await db
    .select({
      id: workspaces.id,
      monthlyPointsAllowance: workspaces.monthlyPointsAllowance,
      giftBudgetPeriod: workspaces.giftBudgetPeriod,
    })
    .from(workspaces)
    .where(
      and(
        sql`${workspaces.monthlyPointsAllowance} > 0`,
        eq(workspaces.subscriptionStatus, 'active'),
      ),
    )

  for (const ws of activeWorkspaces) {
    const allowance = ws.monthlyPointsAllowance ?? 0
    if (allowance <= 0) continue

    const members = await db
      .select({
        id: workspaceMembers.id,
        pointsAllowancePeriodStart: workspaceMembers.pointsAllowancePeriodStart,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, ws.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    const eligibleIds: string[] = []
    for (const m of members) {
      const periodStart = m.pointsAllowancePeriodStart
      if (periodStart && isInCurrentPeriod(periodStart, ws.giftBudgetPeriod ?? 'monthly', now)) {
        continue
      }
      eligibleIds.push(m.id)
    }

    if (eligibleIds.length === 0) continue

    await db
      .update(workspaceMembers)
      .set({
        pointsAllowanceRemaining: allowance,
        pointsAllowancePeriodStart: now,
        updatedAt: now,
      })
      .where(inArray(workspaceMembers.id, eligibleIds))

    await db.insert(pointsTransactions).values(
      eligibleIds.map((memberId) => ({
        workspaceId: ws.id,
        memberId,
        balanceType: 'allowance' as const,
        type: 'allowance_grant' as const,
        points: allowance,
      })),
    )

    membersUpdated += eligibleIds.length
    workspacesUpdated++
  }

  return { workspacesUpdated, membersUpdated, timestamp: now.toISOString() }
}

function isInCurrentPeriod(
  periodStart: Date,
  period: string,
  now: Date,
): boolean {
  const start = new Date(periodStart)
  const diffMs = now.getTime() - start.getTime()
  const diffDays = diffMs / (1000 * 60 * 60 * 24)

  switch (period) {
    case 'monthly':
      return diffDays < 30
    case 'quarterly':
      return diffDays < 90
    case 'annual':
      return diffDays < 365
    default:
      return diffDays < 30
  }
}
