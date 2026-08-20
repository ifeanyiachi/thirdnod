export type WorkspaceRole =
  | 'owner'
  | 'workspace_admin'
  | 'manager'
  | 'team_lead'
  | 'member'

export type StoredWorkspaceRole = WorkspaceRole

const ROLE_RANK: Record<WorkspaceRole, number> = {
  owner: 4,
  workspace_admin: 3,
  manager: 2,
  team_lead: 1,
  member: 0,
} as const

export type Permission =
  // Owner-only
  | 'workspace.delete'
  // Admin (owner + workspace_admin)
  | 'workspace.update'
  | 'members.manage'
  | 'invites.manage'
  | 'values.manage'
  | 'leaderboard.configure'
  | 'directory.update'
  | 'import.members'
  | 'feed.moderate'
  | 'store.manage'
  | 'fulfillment.manage'
  | 'awards.managePrograms'
  | 'departments.manage'
  | 'teams.manage'
  | 'milestones.configure'
  | 'badges.manage'
  | 'highlights.pending'
  | 'bonuses.pending'
  // Manager (admin + manager + team_lead)
  | 'analytics.view'
  | 'highlights.create'
  | 'bonuses.create'
  | 'cards.manage'
  // Member (all roles)
  | 'nods.send'
  | 'feed.view'
  | 'awards.nominate'
  | 'cards.sign'
  | 'store.browse'
  | 'members.list'
  | 'projects.view'

const MEMBER_PERMISSIONS: readonly Permission[] = [
  'nods.send',
  'feed.view',
  'awards.nominate',
  'cards.sign',
  'store.browse',
  'members.list',
  'projects.view',
]

const MANAGER_PERMISSIONS: readonly Permission[] = [
  ...MEMBER_PERMISSIONS,
  'analytics.view',
  'highlights.create',
  'bonuses.create',
  'cards.manage',
]

const ADMIN_PERMISSIONS: readonly Permission[] = [
  ...MANAGER_PERMISSIONS,
  'workspace.update',
  'members.manage',
  'invites.manage',
  'values.manage',
  'leaderboard.configure',
  'directory.update',
  'import.members',
  'feed.moderate',
  'store.manage',
  'fulfillment.manage',
  'awards.managePrograms',
  'departments.manage',
  'teams.manage',
  'milestones.configure',
  'badges.manage',
  'highlights.pending',
  'bonuses.pending',
]

const OWNER_PERMISSIONS: readonly Permission[] = [
  ...ADMIN_PERMISSIONS,
  'workspace.delete',
]

const ROLE_PERMISSIONS: Record<WorkspaceRole, readonly Permission[]> = {
  owner: OWNER_PERMISSIONS,
  workspace_admin: ADMIN_PERMISSIONS,
  manager: MANAGER_PERMISSIONS,
  team_lead: MANAGER_PERMISSIONS,
  member: MEMBER_PERMISSIONS,
}

export function hasPermission(role: WorkspaceRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission)
}

export function hasMinRole(role: WorkspaceRole, minRole: WorkspaceRole): boolean {
  return ROLE_RANK[role] >= ROLE_RANK[minRole]
}

export function effectiveRole(
  memberRole: StoredWorkspaceRole,
  isOwner: boolean,
): WorkspaceRole {
  if (memberRole === 'owner') return 'owner'
  return isOwner ? 'owner' : memberRole
}
