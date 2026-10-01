import { AppError } from '../../shared/errors'
import type { MemberId, UserId, WorkspaceId } from '../../shared/ids'
import type {
  EffectiveRole,
  PermissionName,
  WorkspaceAccessGrant,
} from '../../shared/ports'

/**
 * Pure workspace access rules. These functions never touch the database or the
 * auth framework so the owner/admin/manager/member/suspended/removed and
 * cross-workspace matrix can be proven without infrastructure.
 */

export type StoredRole = 'owner' | 'workspace_admin' | 'manager' | 'member'

/**
 * The membership row as the repository reports it, before any effective-role or
 * status interpretation.
 */
export type MembershipRecord = {
  memberId: MemberId
  userId: UserId
  workspaceId: WorkspaceId
  storedRole: StoredRole
  status: string
  isWorkspaceOwner: boolean
}

/**
 * A named permission policy. The concrete policy is injected so the shared
 * kernel does not depend on the product permission catalogue and tests can use
 * a fake.
 */
export interface PermissionPolicy {
  readonly name: string
  isSatisfiedBy(role: EffectiveRole, permission: PermissionName): boolean
}

const ACTIVE_STATUS = 'active'

export function resolveEffectiveRole(
  record: Pick<MembershipRecord, 'storedRole' | 'isWorkspaceOwner'>,
): EffectiveRole {
  if (record.storedRole === 'owner') return 'owner'
  return record.isWorkspaceOwner ? 'owner' : record.storedRole
}

export function evaluateMembership(input: {
  record: MembershipRecord | null
  workspaceId: WorkspaceId
}): WorkspaceAccessGrant {
  const { record, workspaceId } = input
  if (!record) {
    throw new AppError('FORBIDDEN', 'Not a member of this workspace')
  }
  if (record.workspaceId !== workspaceId) {
    throw new AppError('FORBIDDEN', 'Membership belongs to a different workspace')
  }
  if (record.status !== ACTIVE_STATUS) {
    throw new AppError('FORBIDDEN', `Workspace membership is not active (${record.status})`)
  }
  return {
    memberId: record.memberId,
    userId: record.userId,
    workspaceId,
    role: resolveEffectiveRole(record),
  }
}

export function evaluatePermission(input: {
  record: MembershipRecord | null
  workspaceId: WorkspaceId
  permission: PermissionName
  policy: PermissionPolicy
}): WorkspaceAccessGrant {
  const grant = evaluateMembership(input)
  if (!input.policy.isSatisfiedBy(grant.role, input.permission)) {
    throw new AppError('FORBIDDEN', `Missing permission: ${input.permission}`)
  }
  return grant
}
