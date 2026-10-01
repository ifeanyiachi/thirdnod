import { and, desc, gte, inArray, sql } from 'drizzle-orm'
import { db } from './db'
import { operationalMetricSamples } from './db/schema'

export type OperationalModule =
  | 'platform'
  | 'analytics'
  | 'notifications'
  | 'commerce'
  | 'recognition'

export type OperationalMetric =
  | 'queue_run_duration_ms'
  | 'analytics_refresh_duration_ms'
  | 'payment_webhook_duration_ms'
  | 'commerce_reconciliation_mismatch_count'
  | 'notification_delivery_duration_ms'
  | 'cache_hit'
  | 'cache_miss'
  | 'cache_invalidation_failure'

export type OperationalMetricSummary = {
  module: string
  metric: string
  samples: number
  successes: number
  average: number
  p95: number
  maximum: number
  lastRecordedAt: string | null
}

export async function recordOperationalMetric(input: {
  module: OperationalModule
  metric: OperationalMetric
  value: number
  unit?: string
  success?: boolean
  metadata?: Record<string, unknown>
}) {
  try {
    await db.insert(operationalMetricSamples).values({
      module: input.module,
      metric: input.metric,
      value: Math.max(0, Math.round(input.value)),
      unit: input.unit ?? 'count',
      success: input.success ?? true,
      metadata: input.metadata ?? {},
    })
  } catch (error) {
    console.error('[operations.metric]', {
      module: input.module,
      metric: input.metric,
      error,
    })
  }
}

export async function getOperationalMetricSummary(input: {
  since?: Date
  modules?: OperationalModule[]
  } = {}): Promise<OperationalMetricSummary[]> {
  const since = input.since ?? new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
  const conditions = [gte(operationalMetricSamples.recordedAt, since)]
  if (input.modules?.length) {
    conditions.push(inArray(operationalMetricSamples.module, input.modules))
  }

  try {
    const rows = await db
      .select({
        module: operationalMetricSamples.module,
        metric: operationalMetricSamples.metric,
        samples: sql<number>`count(*)::int`,
        successes: sql<number>`count(*) filter (where ${operationalMetricSamples.success})::int`,
        average: sql<number>`round(avg(${operationalMetricSamples.value}))::int`,
        p95: sql<number>`round(percentile_cont(0.95) within group (order by ${operationalMetricSamples.value}))::int`,
        maximum: sql<number>`max(${operationalMetricSamples.value})::int`,
        lastRecordedAt: sql<Date>`max(${operationalMetricSamples.recordedAt})`,
      })
      .from(operationalMetricSamples)
      .where(and(...conditions))
      .groupBy(operationalMetricSamples.module, operationalMetricSamples.metric)
      .orderBy(desc(operationalMetricSamples.module), desc(operationalMetricSamples.metric))

    return rows.map((row) => ({
      module: row.module,
      metric: row.metric,
      samples: Number(row.samples),
      successes: Number(row.successes),
      average: Number(row.average ?? 0),
      p95: Number(row.p95 ?? 0),
      maximum: Number(row.maximum ?? 0),
      lastRecordedAt: row.lastRecordedAt?.toISOString() ?? null,
    }))
  } catch (error) {
    console.error('[operations.summary]', { error })
    return []
  }
}
