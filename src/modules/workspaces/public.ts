export type {
  EffectiveRole,
  PermissionName,
  WorkspaceAccessGrant,
  WorkspaceAccessPort,
} from '../shared/ports'
export type { MemberId, UserId, WorkspaceId } from '../shared/ids'

export type {
  DepartmentSummary,
  MembershipRepository,
  TeamSummary,
  WorkspaceAccessApplication,
  WorkspaceDirectory,
  WorkspaceDirectoryRepository,
  WorkspaceMemberSummary,
  WorkspaceRecognitionMode,
  WorkspaceSummary,
} from './application/contracts'
export { createWorkspaceAccess } from './application/workspace-access'
export { createWorkspaceDirectory } from './application/workspace-directory'
export type { MembershipRecord, PermissionPolicy, StoredRole } from './domain/access'
export {
  createDrizzleMembershipRepository,
  createDrizzleWorkspaceDirectoryRepository,
} from './infrastructure/drizzle-workspace-repository'
export { rolePermissionPolicy } from './infrastructure/permission-policy'

export type WorkspaceQuery = {
  workspaceId: import('../shared/ids').WorkspaceId
}
