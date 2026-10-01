import { access, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')

const requiredFiles = [
  'docs/phase3-test-matrix.md',
  'docs/phase3-exit-report.md',
  'src/modules/identity/infrastructure/better-auth-auth-context.ts',
  'src/modules/workspaces/domain/access.ts',
  'src/modules/workspaces/domain/access.test.ts',
  'src/modules/workspaces/application/workspace-access.ts',
  'src/modules/workspaces/application/workspace-directory.ts',
  'src/modules/workspaces/infrastructure/drizzle-workspace-repository.ts',
  'src/modules/workspaces/infrastructure/permission-policy.ts',
]

for (const file of requiredFiles) await access(join(root, file))

const sourceRequirements: Record<string, string[]> = {
  'src/modules/shared/ports.ts': ['requirePermission', 'WorkspaceAccessGrant'],
  'src/modules/workspaces/domain/access.ts': [
    'resolveEffectiveRole',
    'evaluateMembership',
    'evaluatePermission',
    'PermissionPolicy',
  ],
  'src/modules/composition-root.ts': [
    'createWorkspaceAccess',
    'createWorkspaceDirectory',
    'createAuthContext',
  ],
  // The v1 auth surface must authorize through the Workspaces access port.
  'src/lib/api-v1-auth.ts': [
    'getApplicationComposition',
    'workspaces.access.requirePermission',
    'workspaces.access.requireMember',
  ],
}

for (const [file, requirements] of Object.entries(sourceRequirements)) {
  const source = await readFile(join(root, file), 'utf8')
  for (const requirement of requirements) {
    if (!source.includes(requirement)) {
      throw new Error(`${file} is missing the Phase 3 boundary: ${requirement}`)
    }
  }
}

// The v1 auth surface must not run its own inline role/permission logic anymore.
const apiAuth = await readFile(join(root, 'src/lib/api-v1-auth.ts'), 'utf8')
for (const banned of ['effectiveRole(', 'hasPermission(']) {
  if (apiAuth.includes(banned)) {
    throw new Error(`src/lib/api-v1-auth.ts still calls ${banned} directly instead of the Workspaces access port`)
  }
}

console.log(
  `Phase 3 control check passed: ${requiredFiles.length} evidence/boundary files and ${Object.keys(sourceRequirements).length} port surfaces verified.`,
)
