import { describe, expect, it, vi } from 'vitest'
import { asMemberId, asUserId, asWorkspaceId } from '../../shared/ids'
import { createWorkspaceAccess } from '../application/workspace-access'
import type { MembershipRepository } from '../application/contracts'
import type { MembershipRecord, PermissionPolicy, StoredRole } from './access'
import {
  evaluateMembership,
  evaluatePermission,
  resolveEffectiveRole,
} from './access'

const workspaceId = asWorkspaceId('workspace-1')
const otherWorkspaceId = asWorkspaceId('workspace-2')

function record(overrides: Partial<MembershipRecord> = {}): MembershipRecord {
  return {
    memberId: asMemberId('member-1'),
    userId: asUserId('user-1'),
    workspaceId,
    storedRole: 'member',
    status: 'active',
    isWorkspaceOwner: false,
    ...overrides,
  }
}

// A policy that grants a permission only to workspace_admin and above.
const adminOnlyPolicy: PermissionPolicy = {
  name: 'test-admin-only',
  isSatisfiedBy(role) {
    return role === 'owner' || role === 'workspace_admin'
  },
}

describe('resolveEffectiveRole', () => {
  it('treats the workspace owner as owner regardless of stored role', () => {
    expect(resolveEffectiveRole({ storedRole: 'member', isWorkspaceOwner: true })).toBe('owner')
    expect(resolveEffectiveRole({ storedRole: 'owner', isWorkspaceOwner: false })).toBe('owner')
  })

  it('preserves the stored role for non-owners', () => {
    const roles: StoredRole[] = ['workspace_admin', 'manager', 'member']
    for (const storedRole of roles) {
      expect(resolveEffectiveRole({ storedRole, isWorkspaceOwner: false })).toBe(storedRole)
    }
  })
})

describe('evaluateMembership', () => {
  it('grants active members of the requested workspace', () => {
    const grant = evaluateMembership({ record: record({ storedRole: 'manager' }), workspaceId })
    expect(grant).toEqual({
      memberId: asMemberId('member-1'),
      userId: asUserId('user-1'),
      workspaceId,
      role: 'manager',
    })
  })

  it('rejects a missing membership', () => {
    expect(() => evaluateMembership({ record: null, workspaceId })).toThrow(/Not a member/)
  })

  it('rejects a membership that belongs to a different workspace (cross-workspace)', () => {
    expect(() =>
      evaluateMembership({ record: record({ workspaceId: otherWorkspaceId }), workspaceId }),
    ).toThrow(/different workspace/)
  })

  it.each(['suspended', 'removed', 'pending_claim', 'invited'])(
    'rejects a %s membership',
    (status) => {
      expect(() => evaluateMembership({ record: record({ status }), workspaceId })).toThrow(
        /not active/,
      )
    },
  )
})

describe('evaluatePermission', () => {
  it.each([
    ['owner via ownership', { storedRole: 'member' as StoredRole, isWorkspaceOwner: true }, true],
    ['workspace_admin', { storedRole: 'workspace_admin' as StoredRole }, true],
    ['manager', { storedRole: 'manager' as StoredRole }, false],
    ['member', { storedRole: 'member' as StoredRole }, false],
  ])('resolves the admin-only policy for %s', (_label, overrides, allowed) => {
    const call = () =>
      evaluatePermission({
        record: record(overrides),
        workspaceId,
        permission: 'workspace.update',
        policy: adminOnlyPolicy,
      })
    if (allowed) expect(call().role).toBeDefined()
    else expect(call).toThrow(/Missing permission/)
  })

  it('rejects a suspended member before checking the permission', () => {
    expect(() =>
      evaluatePermission({
        record: record({ storedRole: 'workspace_admin', status: 'suspended' }),
        workspaceId,
        permission: 'workspace.update',
        policy: adminOnlyPolicy,
      }),
    ).toThrow(/not active/)
  })
})

describe('createWorkspaceAccess', () => {
  function setup(row: MembershipRecord | null) {
    const repository: MembershipRepository = {
      findMembership: vi.fn(async () => row),
    }
    return createWorkspaceAccess({ repository, policy: adminOnlyPolicy })
  }

  it('requireMember returns the grant for an active member', async () => {
    const access = setup(record({ storedRole: 'member' }))
    await expect(access.requireMember({ userId: asUserId('user-1'), workspaceId })).resolves.toMatchObject(
      { role: 'member', workspaceId },
    )
  })

  it('requirePermission enforces the injected policy', async () => {
    const access = setup(record({ storedRole: 'manager' }))
    await expect(
      access.requirePermission({ userId: asUserId('user-1'), workspaceId, permission: 'workspace.update' }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })

  it('requirePermission grants an admin', async () => {
    const access = setup(record({ storedRole: 'workspace_admin' }))
    await expect(
      access.requirePermission({ userId: asUserId('user-1'), workspaceId, permission: 'workspace.update' }),
    ).resolves.toMatchObject({ role: 'workspace_admin' })
  })

  it('rejects a user who is only a member of another workspace', async () => {
    const access = setup(null)
    await expect(
      access.requireMember({ userId: asUserId('user-1'), workspaceId }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
  })
})
