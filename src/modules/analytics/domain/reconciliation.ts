/**
 * Pure analytics reconciliation. Compares totals computed from the transactional
 * source tables against the totals stored in the daily read models, so drift (a
 * missed refresh, a bug, a partial write) is detectable without infrastructure.
 */

export type MetricTotals = Record<string, number>

export type ReconciliationMismatch = {
  metric: string
  source: number
  readModel: number
  /** readModel - source; positive means the read model over-counts. */
  delta: number
}

export type ReconciliationReport = {
  ok: boolean
  checked: number
  mismatches: ReconciliationMismatch[]
}

export function reconcileTotals(
  source: MetricTotals,
  readModel: MetricTotals,
): ReconciliationReport {
  const metrics = new Set([...Object.keys(source), ...Object.keys(readModel)])
  const mismatches: ReconciliationMismatch[] = []

  for (const metric of metrics) {
    const sourceValue = source[metric] ?? 0
    const readModelValue = readModel[metric] ?? 0
    if (sourceValue !== readModelValue) {
      mismatches.push({
        metric,
        source: sourceValue,
        readModel: readModelValue,
        delta: readModelValue - sourceValue,
      })
    }
  }

  return { ok: mismatches.length === 0, checked: metrics.size, mismatches }
}
