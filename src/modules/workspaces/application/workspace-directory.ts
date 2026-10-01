import { AppError } from '../../shared/errors'
import type {
  WorkspaceDirectory,
  WorkspaceDirectoryDependencies,
} from './contracts'

export function createWorkspaceDirectory(
  dependencies: WorkspaceDirectoryDependencies,
): WorkspaceDirectory {
  return {
    async getWorkspace(input) {
      const workspace = await dependencies.repository.getWorkspace(input)
      if (!workspace) throw new AppError('NOT_FOUND', 'Workspace not found')
      return workspace
    },

    listMembers(input) {
      return dependencies.repository.listMembers(input)
    },

    listDepartments(input) {
      return dependencies.repository.listDepartments(input)
    },

    listTeams(input) {
      return dependencies.repository.listTeams(input)
    },
  }
}
