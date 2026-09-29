export type { EffectiveRole, WorkspaceAccessPort } from '../shared/ports'
export type { MemberId, UserId, WorkspaceId } from '../shared/ids'

export type WorkspaceQuery = {
  workspaceId: import('../shared/ids').WorkspaceId
}
