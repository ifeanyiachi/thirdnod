import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  getAnalyticsReadModelRange,
  refreshAnalyticsReadModels,
} from '@/lib/services/analytics-read-models'
import type { MetricTotals } from '../domain/reconciliation'
import type {
  AnalyticsSourcePort,
  AnalyticsWindow,
  AnalyticsWritePort,
} from '../application/contracts'

type AnalyticsDatabase = typeof db

function firstRow(result: unknown): Record<string, unknown> {
  if (Array.isArray(result)) return (result[0] ?? {}) as Record<string, unknown>
  const rows = (result as { rows?: unknown }).rows
  return Array.isArray(rows) ? ((rows[0] ?? {}) as Record<string, unknown>) : {}
}

function num(value: unknown): number {
  return Number(value ?? 0)
}

/**
 * Reads source totals the SAME way `refreshAnalyticsReadModels` builds them, so a
 * reconciliation mismatch means real drift rather than a definition difference.
 */
export function createDrizzleAnalyticsSourcePort(
  database: AnalyticsDatabase = db,
): AnalyticsSourcePort {
  return {
    async getSourceTotals(window: AnalyticsWindow) {
      const wsNods = window.workspaceId ? sql`AND n.workspace_id = ${window.workspaceId}` : sql``
      const wsPoints = window.workspaceId ? sql`AND pt.workspace_id = ${window.workspaceId}` : sql``

      const result = await database.execute(sql`
        SELECT
          (SELECT count(*)::int FROM nods n
            WHERE n.status = 'published' AND n.deleted_at IS NULL
              AND n.published_at >= ${window.from}::date
              AND n.published_at < (${window.to}::date + interval '1 day')
              ${wsNods}) AS nods_published,
          (SELECT count(*)::int FROM nod_reactions r
            INNER JOIN nods n ON n.id = r.nod_id
            WHERE n.status = 'published' AND n.deleted_at IS NULL
              AND r.created_at >= ${window.from}::date
              AND r.created_at < (${window.to}::date + interval '1 day')
              ${wsNods}) AS reactions,
          (SELECT coalesce(sum(abs(pt.points)) FILTER (WHERE pt.balance_type = 'allowance' AND pt.type = 'given'), 0)::int
            FROM points_transactions pt
            WHERE pt.created_at >= ${window.from}::date
              AND pt.created_at < (${window.to}::date + interval '1 day')
              ${wsPoints}) AS points_given
      `)
      const row = firstRow(result)
      return {
        nodsPublished: num(row.nods_published),
        reactions: num(row.reactions),
        pointsGiven: num(row.points_given),
      }
    },

    async getReadModelTotals(window: AnalyticsWindow) {
      const wsFilter = window.workspaceId ? sql`AND workspace_id = ${window.workspaceId}` : sql``
      const result = await database.execute(sql`
        SELECT
          coalesce(sum(nods_published), 0)::int AS nods_published,
          coalesce(sum(reactions), 0)::int AS reactions,
          coalesce(sum(points_given), 0)::int AS points_given
        FROM workspace_daily_metrics
        WHERE metric_date >= ${window.from}::date
          AND metric_date <= ${window.to}::date
          ${wsFilter}
      `)
      const row = firstRow(result)
      return {
        nodsPublished: num(row.nods_published),
        reactions: num(row.reactions),
        pointsGiven: num(row.points_given),
      } satisfies MetricTotals
    },
  }
}

export function createDrizzleAnalyticsWritePort(): AnalyticsWritePort {
  return {
    async refresh(window: AnalyticsWindow) {
      await refreshAnalyticsReadModels(window)
    },
    getBackfillRange() {
      return getAnalyticsReadModelRange()
    },
  }
}
