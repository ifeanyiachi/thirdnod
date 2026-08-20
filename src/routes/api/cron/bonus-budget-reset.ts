import { createFileRoute } from '@tanstack/react-router'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  workspaceBonusSettings,
  managerBonusBudgets,
  workspaceMembers,
} from '@/lib/db/schema'
import { eq, and, sql, lte } from 'drizzle-orm'

export const Route = createFileRoute('/api/cron/bonus-budget-reset')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await resetExpiredBudgets()
        return Response.json(result)
      },
    },
  },
})

async function resetExpiredBudgets() {
  const now = new Date()

  // Find workspaces with bonuses enabled whose current period has ended
  const workspacesNeedingReset = await db
    .select({
      workspaceId: workspaceBonusSettings.workspaceId,
      defaultManagerBudget: workspaceBonusSettings.defaultManagerBudget,
      budgetPeriod: workspaceBonusSettings.budgetPeriod,
    })
    .from(workspaceBonusSettings)
    .where(eq(workspaceBonusSettings.enabled, true))

  let created = 0

  for (const ws of workspacesNeedingReset) {
    const { start, end } = getCurrentPeriodBounds(ws.budgetPeriod)

    // Check if this workspace already has budgets for the current period
    const [existing] = await db
      .select({ id: managerBonusBudgets.id })
      .from(managerBonusBudgets)
      .where(
        and(
          eq(managerBonusBudgets.workspaceId, ws.workspaceId),
          eq(managerBonusBudgets.periodStart, start),
        ),
      )
      .limit(1)

    if (existing) continue

    // Get all managers in this workspace
    const managers = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, ws.workspaceId),
          eq(workspaceMembers.status, 'active'),
          sql`${workspaceMembers.role} IN ('workspace_admin', 'manager', 'team_lead')`,
        ),
      )

    if (managers.length === 0) continue

    // Check for per-manager overrides from last period
    const lastPeriodBudgets = await db
      .select({
        memberId: managerBonusBudgets.memberId,
        budgetAllocated: managerBonusBudgets.budgetAllocated,
      })
      .from(managerBonusBudgets)
      .where(
        and(
          eq(managerBonusBudgets.workspaceId, ws.workspaceId),
          lte(managerBonusBudgets.periodEnd, now),
        ),
      )
      .orderBy(sql`${managerBonusBudgets.periodStart} DESC`)

    const overrideMap = new Map(
      lastPeriodBudgets.map((b) => [b.memberId, b.budgetAllocated]),
    )

    await db.insert(managerBonusBudgets).values(
      managers.map((m) => ({
        workspaceId: ws.workspaceId,
        memberId: m.id,
        budgetAllocated: overrideMap.get(m.id) ?? ws.defaultManagerBudget,
        budgetUsed: 0,
        periodStart: start,
        periodEnd: end,
      })),
    ).onConflictDoNothing()

    created += managers.length
  }

  return { workspacesChecked: workspacesNeedingReset.length, budgetsCreated: created, timestamp: now.toISOString() }
}

function getCurrentPeriodBounds(period: 'monthly' | 'quarterly' | 'annual') {
  const now = new Date()
  let start: Date
  let end: Date

  if (period === 'monthly') {
    start = new Date(now.getFullYear(), now.getMonth(), 1)
    end = new Date(now.getFullYear(), now.getMonth() + 1, 1)
  } else if (period === 'quarterly') {
    const quarter = Math.floor(now.getMonth() / 3)
    start = new Date(now.getFullYear(), quarter * 3, 1)
    end = new Date(now.getFullYear(), (quarter + 1) * 3, 1)
  } else {
    start = new Date(now.getFullYear(), 0, 1)
    end = new Date(now.getFullYear() + 1, 0, 1)
  }

  return { start, end }
}
