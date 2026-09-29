export type { EventEnvelope, EventPublisher } from '../shared'
export type { WorkspaceId } from '../shared/ids'

export type AnalyticsRefreshCommand = {
  from: string
  to: string
  workspaceId?: import('../shared/ids').WorkspaceId
}
