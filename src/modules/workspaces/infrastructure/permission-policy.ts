import {
  hasPermission,
  type Permission,
  type WorkspaceRole,
} from '@/lib/permissions'
import type { EffectiveRole, PermissionName } from '../../shared/ports'
import type { PermissionPolicy } from '../domain/access'

/**
 * Named permission policy backed by the workspace permission catalogue in
 * `@/lib/permissions`. Keeping the catalogue in one place avoids duplicating the
 * role→permission map while still exposing it to the module through a port.
 */
export const rolePermissionPolicy: PermissionPolicy = {
  name: 'workspace-role-permissions',
  isSatisfiedBy(role: EffectiveRole, permission: PermissionName): boolean {
    return hasPermission(role as WorkspaceRole, permission as Permission)
  },
}
