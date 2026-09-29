export type { PaymentProviderPort, StoragePort } from '../shared/ports'
export type { UserId, WorkspaceId } from '../shared/ids'

export type CommerceCommandContext = {
  actorUserId: import('../shared/ids').UserId
  workspaceId: import('../shared/ids').WorkspaceId | null
}
