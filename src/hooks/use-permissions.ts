import { useMemo } from 'react'
import {
  effectiveRole,
  hasPermission,
  hasMinRole,
  type Permission,
  type StoredWorkspaceRole,
} from '@/lib/permissions'

export function usePermissions(
  memberRole: string | null,
  isOwner: boolean,
) {
  const role = effectiveRole(
    (memberRole ?? 'member') as StoredWorkspaceRole,
    isOwner,
  )
  return useMemo(
    () => ({
      role,
      can: (p: Permission) => hasPermission(role, p),
      isAdmin: hasMinRole(role, 'workspace_admin'),
      isManager: hasMinRole(role, 'manager'),
      isOwner: role === 'owner',
    }),
    [role],
  )
}
