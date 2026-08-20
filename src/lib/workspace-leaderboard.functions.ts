import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and } from 'drizzle-orm'
import { db } from './db'
import { leaderboardConfigs } from './db/schema'
import { requireWorkspaceMember, requirePermission } from './workspace-auth'

const LEADERBOARD_METRICS = [
  'recognition_given',
  'recognition_received',
  'points_given',
  'points_received',
  'badges_earned',
  'longest_streak',
] as const

type LeaderboardMetric = (typeof LEADERBOARD_METRICS)[number]

const DEFAULT_CONFIGS: Array<{
  metricType: LeaderboardMetric
  visibility: 'all' | 'managers' | 'admins' | 'off'
  resetPeriod: 'weekly' | 'monthly' | 'quarterly' | 'annual' | 'never'
}> = [
  { metricType: 'recognition_given', visibility: 'all', resetPeriod: 'monthly' },
  { metricType: 'recognition_received', visibility: 'all', resetPeriod: 'monthly' },
  { metricType: 'points_given', visibility: 'all', resetPeriod: 'monthly' },
  { metricType: 'points_received', visibility: 'all', resetPeriod: 'monthly' },
  { metricType: 'badges_earned', visibility: 'all', resetPeriod: 'never' },
  { metricType: 'longest_streak', visibility: 'all', resetPeriod: 'never' },
]

const slugSchema = z.object({ slug: z.string() })

const updateConfigSchema = z.object({
  slug: z.string(),
  configs: z.array(z.object({
    metricType: z.enum(LEADERBOARD_METRICS),
    visibility: z.enum(['all', 'managers', 'admins', 'off']),
    resetPeriod: z.enum(['weekly', 'monthly', 'quarterly', 'annual', 'never']),
  })),
})

const resetSchema = z.object({
  slug: z.string(),
  metricType: z.enum(LEADERBOARD_METRICS),
})

export const getLeaderboardConfig = createServerFn({ method: 'GET' })
  .inputValidator((d: unknown) => slugSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const configs = await db
      .select()
      .from(leaderboardConfigs)
      .where(eq(leaderboardConfigs.workspaceId, workspace.id))

    if (configs.length === 0) {
      return DEFAULT_CONFIGS.map((c) => ({
        ...c,
        id: '',
        workspaceId: workspace.id,
        lastResetAt: null as Date | null,
        createdAt: null as Date | null,
        updatedAt: null as Date | null,
      }))
    }

    return configs
  })

export const updateLeaderboardConfig = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => updateConfigSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'leaderboard.configure')

    await db.transaction(async (tx) => {
      await tx
        .delete(leaderboardConfigs)
        .where(eq(leaderboardConfigs.workspaceId, workspace.id))

      if (data.configs.length > 0) {
        await tx
          .insert(leaderboardConfigs)
          .values(data.configs.map((c) => ({
            workspaceId: workspace.id,
            metricType: c.metricType,
            visibility: c.visibility,
            resetPeriod: c.resetPeriod,
          })))
      }
    })

    return { success: true }
  })

export const resetLeaderboard = createServerFn({ method: 'POST' })
  .inputValidator((d: unknown) => resetSchema.parse(d))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'leaderboard.configure')

    await db
      .update(leaderboardConfigs)
      .set({ lastResetAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(leaderboardConfigs.workspaceId, workspace.id),
          eq(leaderboardConfigs.metricType, data.metricType),
        ),
      )

    return { success: true }
  })
