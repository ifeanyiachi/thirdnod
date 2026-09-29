export type { EmailPort, EventPublisher } from '../shared/ports'
export type { UserId, WorkspaceId } from '../shared/ids'

export type NotificationIntent = {
  userId: import('../shared/ids').UserId
  type: string
  title: string
  body: string
  data?: Record<string, unknown>
  workspaceId?: import('../shared/ids').WorkspaceId | null
}
