import { evaluateMembership, evaluatePermission } from '../domain/access'
import type {
  WorkspaceAccessApplication,
  WorkspaceAccessDependencies,
} from './contracts'

export function createWorkspaceAccess(
  dependencies: WorkspaceAccessDependencies,
): WorkspaceAccessApplication {
  return {
    async requireMember(input) {
      const record = await dependencies.repository.findMembership(input)
      return evaluateMembership({ record, workspaceId: input.workspaceId })
    },

    async requirePermission(input) {
      const record = await dependencies.repository.findMembership({
        userId: input.userId,
        workspaceId: input.workspaceId,
      })
      return evaluatePermission({
        record,
        workspaceId: input.workspaceId,
        permission: input.permission,
        policy: dependencies.policy,
      })
    },
  }
}
