import type { QueueMetrics } from './event-queue'
import type { OperationalMetricSummary } from './operational-metrics'

export const OPERATIONS_THRESHOLDS = {
  queueOldestPendingMs: 15 * 60 * 1000,
  maxDeadLetters: 0,
  authenticatedReadP95Ms: 750,
  recognitionWriteP95Ms: 1_000,
  analyticsP95Ms: 2_000,
  webhookP95Ms: 1_000,
  queueRunP95Ms: 30_000,
  analyticsRefreshP95Ms: 2_000,
} as const

export type OperationalAlert = {
  code: string
  severity: 'warning' | 'critical'
  message: string
  value: number
  threshold: number
}

export function evaluateOperationalAlerts(input: {
  scheduled: QueueMetrics
  outbox: QueueMetrics
  webhookPending: number
  telemetry: OperationalMetricSummary[]
}) {
  const alerts: OperationalAlert[] = []
  const add = (alert: OperationalAlert) => alerts.push(alert)

  for (const [name, queue] of [['scheduled', input.scheduled], ['outbox', input.outbox]] as const) {
    if (queue.oldestPendingAgeMs > OPERATIONS_THRESHOLDS.queueOldestPendingMs) {
      add({
        code: `${name}.pending_too_old`,
        severity: 'critical',
        message: `${name} queue has pending work older than 15 minutes`,
        value: queue.oldestPendingAgeMs,
        threshold: OPERATIONS_THRESHOLDS.queueOldestPendingMs,
      })
    }
    if (queue.deadLetter > OPERATIONS_THRESHOLDS.maxDeadLetters) {
      add({
        code: `${name}.dead_letter`,
        severity: 'critical',
        message: `${name} queue contains dead-lettered work`,
        value: queue.deadLetter,
        threshold: OPERATIONS_THRESHOLDS.maxDeadLetters,
      })
    }
  }

  if (input.webhookPending > 0) {
    add({
      code: 'payments.webhooks_unprocessed',
      severity: 'warning',
      message: 'Payment webhooks are awaiting processing',
      value: input.webhookPending,
      threshold: 0,
    })
  }

  const p95Thresholds: Record<string, number> = {
    authenticated_read_p95_ms: OPERATIONS_THRESHOLDS.authenticatedReadP95Ms,
    recognition_write_p95_ms: OPERATIONS_THRESHOLDS.recognitionWriteP95Ms,
    analytics_p95_ms: OPERATIONS_THRESHOLDS.analyticsP95Ms,
    webhook_p95_ms: OPERATIONS_THRESHOLDS.webhookP95Ms,
    queue_run_duration_ms: OPERATIONS_THRESHOLDS.queueRunP95Ms,
    analytics_refresh_duration_ms: OPERATIONS_THRESHOLDS.analyticsRefreshP95Ms,
    payment_webhook_duration_ms: OPERATIONS_THRESHOLDS.webhookP95Ms,
  }
  for (const sample of input.telemetry) {
    const threshold = p95Thresholds[sample.metric]
    if (threshold !== undefined && sample.p95 > threshold) {
      add({
        code: `${sample.module}.${sample.metric}`,
        severity: 'warning',
        message: `${sample.module} ${sample.metric} is above its p95 target`,
        value: sample.p95,
        threshold,
      })
    }
  }

  return alerts
}
