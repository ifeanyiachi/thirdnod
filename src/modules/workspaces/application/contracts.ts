import type { MemberId, UserId, WorkspaceId } from '../../shared/ids'
import type {
  EffectiveRole,
  WorkspaceAccessPort,
} from '../../shared/ports'
import type { MembershipRecord, PermissionPolicy } from '../domain/access'

/**
 * Membership lookup used by the access port. It returns the raw membership row;
 * the pure domain interprets status and effective role.
 */
export interface MembershipRepository {
  findMembership(input: {
    userId: UserId
    workspaceId: WorkspaceId
  }): Promise<MembershipRecord | null>
}

export type WorkspaceAccessDependencies = {
  repository: MembershipRepository
  policy: PermissionPolicy
}

export type WorkspaceAccessApplication = WorkspaceAccessPort

/** Read contracts — the public directory surface for workspace metadata. */

export type WorkspaceRecognitionMode = 'cash' | 'points' | 'hybrid'

export type WorkspaceSummary = {
  id: WorkspaceId
  name: string
  slug: string
  ownerId: UserId
  recognitionMode: WorkspaceRecognitionMode | null
  currencyCode: string | null
  subscriptionPlan: string | null
  subscriptionStatus: string | null
}

export type WorkspaceMemberSummary = {
  memberId: MemberId
  userId: UserId
  name: string | null
  email: string | null
  role: EffectiveRole
  status: string
  jobTitle: string | null
  departmentId: string | null
  departmentName: string | null
}

export type DepartmentSummary = {
  id: string
  name: string
  description: string | null
  headMemberId: MemberId | null
}

export type TeamSummary = {
  id: string
  name: string
  description: string | null
  isArchived: boolean
  visibility: string | null
}

export interface WorkspaceDirectoryRepository {
  getWorkspace(input: { workspaceId: WorkspaceId }): Promise<WorkspaceSummary | null>
  listMembers(input: { workspaceId: WorkspaceId }): Promise<WorkspaceMemberSummary[]>
  listDepartments(input: { workspaceId: WorkspaceId }): Promise<DepartmentSummary[]>
  listTeams(input: { workspaceId: WorkspaceId }): Promise<TeamSummary[]>
}

export type WorkspaceDirectory = {
  getWorkspace(input: { workspaceId: WorkspaceId }): Promise<WorkspaceSummary>
  listMembers(input: { workspaceId: WorkspaceId }): Promise<WorkspaceMemberSummary[]>
  listDepartments(input: { workspaceId: WorkspaceId }): Promise<DepartmentSummary[]>
  listTeams(input: { workspaceId: WorkspaceId }): Promise<TeamSummary[]>
}

export type WorkspaceDirectoryDependencies = {
  repository: WorkspaceDirectoryRepository
}
