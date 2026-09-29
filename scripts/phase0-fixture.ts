export const PHASE0_FIXTURE = {
  workspaces: {
    alpha: {
      id: '00000000-0000-4000-8000-000000000001',
      slug: 'phase0-alpha',
      name: 'Phase 0 Alpha Workspace',
      ownerId: '00000000-0000-4000-8000-000000000101',
    },
    beta: {
      id: '00000000-0000-4000-8000-000000000002',
      slug: 'phase0-beta',
      name: 'Phase 0 Beta Workspace',
      ownerId: '00000000-0000-4000-8000-000000000104',
    },
  },
  users: [
    { id: '00000000-0000-4000-8000-000000000101', email: 'phase0.alpha.owner@example.test', name: 'Phase 0 Alpha Owner' },
    { id: '00000000-0000-4000-8000-000000000102', email: 'phase0.alpha.member@example.test', name: 'Phase 0 Alpha Member' },
    { id: '00000000-0000-4000-8000-000000000103', email: 'phase0.shared.member@example.test', name: 'Phase 0 Shared Member' },
    { id: '00000000-0000-4000-8000-000000000104', email: 'phase0.beta.owner@example.test', name: 'Phase 0 Beta Owner' },
    { id: '00000000-0000-4000-8000-000000000105', email: 'phase0.beta.member@example.test', name: 'Phase 0 Beta Member' },
    { id: '00000000-0000-4000-8000-000000000106', email: 'phase0.suspended@example.test', name: 'Phase 0 Suspended User' },
  ],
  memberships: [
    { workspaceId: '00000000-0000-4000-8000-000000000001', userId: '00000000-0000-4000-8000-000000000101', role: 'owner' as const, status: 'active' },
    { workspaceId: '00000000-0000-4000-8000-000000000001', userId: '00000000-0000-4000-8000-000000000102', role: 'member' as const, status: 'active' },
    { workspaceId: '00000000-0000-4000-8000-000000000001', userId: '00000000-0000-4000-8000-000000000103', role: 'member' as const, status: 'active' },
    { workspaceId: '00000000-0000-4000-8000-000000000001', userId: '00000000-0000-4000-8000-000000000106', role: 'member' as const, status: 'suspended' },
    { workspaceId: '00000000-0000-4000-8000-000000000002', userId: '00000000-0000-4000-8000-000000000104', role: 'owner' as const, status: 'active' },
    { workspaceId: '00000000-0000-4000-8000-000000000002', userId: '00000000-0000-4000-8000-000000000103', role: 'member' as const, status: 'active' },
    { workspaceId: '00000000-0000-4000-8000-000000000002', userId: '00000000-0000-4000-8000-000000000105', role: 'member' as const, status: 'active' },
  ],
} as const

export const PHASE0_FIXTURE_MARKER = 'thirdnod-phase0-fixture'
