import type {
  MetricTotals,
  ReconciliationReport,
} from '../domain/reconciliation'

export type AnalyticsWindow = {
  from: string
  to: string
  workspaceId?: string
}

/** Read-only access to transactional source tables and the daily read models. */
export interface AnalyticsSourcePort {
  getSourceTotals(window: AnalyticsWindow): Promise<MetricTotals>
  getReadModelTotals(window: AnalyticsWindow): Promise<MetricTotals>
}

/** Write access to the analytics read-model tables (refresh / backfill). */
export interface AnalyticsWritePort {
  refresh(window: AnalyticsWindow): Promise<void>
  getBackfillRange(): Promise<{ from: string; to: string }>
}

export type AnalyticsApplication = {
  reconcile(window: AnalyticsWindow): Promise<ReconciliationReport>
  refresh(window: AnalyticsWindow): Promise<void>
  backfill(): Promise<{ from: string; to: string }>
}

export type AnalyticsApplicationDependencies = {
  source: AnalyticsSourcePort
  write: AnalyticsWritePort
}
