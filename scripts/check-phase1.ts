import { access, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const requiredFiles = [
  'docs/phase1-test-matrix.md',
  'docs/phase1-security-review.md',
  'docs/phase1-exit-report.md',
  'src/lib/gift-link.functions.test.ts',
  'src/lib/services/points.test.ts',
  'scripts/run-phase1-integration.ts',
  'scripts/run-phase1-webhook-replay.ts',
]

for (const file of requiredFiles) await access(join(root, file))

for (const migration of ['drizzle/0029_phase1_protection.sql', 'drizzle/0036_phase5_tenant_constraints.sql']) {
  const source = await readFile(join(root, migration), 'utf8')
  if (!source.includes('CREATE') && !source.includes('ALTER')) {
    throw new Error(`Phase 1 migration has no executable SQL: ${migration}`)
  }
}

const sourceRequirements: Record<string, string[]> = {
  'src/lib/gift-link.functions.ts': [
    ".for('update')",
    "eq(giftLinks.status, 'pending')",
    'creditWalletInTransaction',
  ],
  'src/lib/store-credit.functions.ts': [
    ".for('update')",
    'lockedExisting',
  ],
  'src/lib/services/points.ts': [
    ".for('update')",
    'eq(pointsTransactions.workspaceId, opts.workspaceId)',
    'eq(pointsTransactions.memberId, opts.memberId)',
  ],
  'src/routes/api/webhooks/paystack.ts': [
    'webhookEvents',
    'onConflictDoNothing',
    'handleChargeSuccess',
  ],
  'src/lib/teams.functions.ts': [
    'eq(orgTeams.workspaceId, workspace.id)',
    'eq(workspaceMembers.workspaceId, workspace.id)',
  ],
  'src/lib/workspace-members.functions.ts': [
    'eq(workspaceMembers.workspaceId, workspace.id)',
  ],
  'src/lib/workspace-nods.functions.ts': [
    'workspace.id',
    'requireWorkspaceMember',
  ],
  'src/lib/workspace-bonus.functions.ts': [
    'eq(bonuses.workspaceId, workspace.id)',
    'requireWorkspaceMember',
  ],
  'src/lib/workspace-awards.functions.ts': [
    'requireWorkspaceMember',
    'workspace.id',
  ],
  'src/lib/workspace-store.functions.ts': [
    'eq(workspaceStoreProducts.workspaceId, workspace.id)',
    'eq(workspaceStoreRedemptions.workspaceId, workspace.id)',
  ],
}

for (const [file, requirements] of Object.entries(sourceRequirements)) {
  const source = await readFile(join(root, file), 'utf8')
  for (const requirement of requirements) {
    if (!source.includes(requirement)) throw new Error(`${file} is missing the Phase 1 protection: ${requirement}`)
  }
}

console.log(`Phase 1 control check passed: ${requiredFiles.length} evidence files and ${Object.keys(sourceRequirements).length} protected surfaces.`)
