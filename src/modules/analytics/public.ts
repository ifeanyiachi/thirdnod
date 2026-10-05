export type { EventEnvelope, EventPublisher } from '../shared'
export type { WorkspaceId } from '../shared/ids'

export type {
  AnalyticsApplication,
  AnalyticsSourcePort,
  AnalyticsWindow,
  AnalyticsWritePort,
} from './application/contracts'
export { createAnalyticsApplication } from './application/analytics-application'
export {
  reconcileTotals,
  type MetricTotals,
  type ReconciliationMismatch,
  type ReconciliationReport,
} from './domain/reconciliation'
export {
  createDrizzleAnalyticsSourcePort,
  createDrizzleAnalyticsWritePort,
} from './infrastructure/drizzle-analytics-ports'

export type AnalyticsRefreshCommand = {
  from: string
  to: string
  workspaceId?: import('../shared/ids').WorkspaceId
}
