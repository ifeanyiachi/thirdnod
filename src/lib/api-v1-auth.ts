import { eq } from 'drizzle-orm'
import { readSession } from './active-session'
import { db } from './db'
import { departments, users, workspaceMembers } from './db/schema'
import type { Permission } from './permissions'
import { getApplicationComposition } from '@/modules/composition-root'
import { asUserId, asWorkspaceId } from '@/modules/shared/ids'
import { isAppError } from '@/modules/shared/errors'

export async function getApiSession(request: Request) {
  return (await readSession(request.headers)).session
}

/**
 * Authorizes an API request against a workspace. Membership, effective role, and
 * permission checks run through the Workspaces access port; workspace metadata is
 * read through the Workspaces directory port. The return shape is unchanged so
 * existing v1 route handlers stay untouched.
 */
export async function getApiWorkspaceAccess(
  request: Request,
  workspaceId: string,
  permission?: Permission,
) {
  const session = await getApiSession(request)
  if (!session?.user) return { status: 401 as const, session: null, workspace: null, member: null }

  const { workspaces } = getApplicationComposition()
  const userId = asUserId(session.user.id)
  const scopedWorkspaceId = asWorkspaceId(workspaceId)

  let grant
  try {
    grant = permission
      ? await workspaces.access.requirePermission({ userId, workspaceId: scopedWorkspaceId, permission })
      : await workspaces.access.requireMember({ userId, workspaceId: scopedWorkspaceId })
  } catch (error) {
    if (isAppError(error) && error.code === 'FORBIDDEN') {
      return { status: 403 as const, session, workspace: null, member: null }
    }
    throw error
  }

  const workspace = await workspaces.directory.getWorkspace({ workspaceId: scopedWorkspaceId })

  return {
    status: 200 as const,
    session,
    workspace: {
      id: workspace.id as string,
      name: workspace.name,
      ownerId: workspace.ownerId as string,
      recognitionMode: workspace.recognitionMode,
    },
    member: {
      id: grant.memberId as string,
      userId: session.user.id,
      role: grant.role,
      status: 'active',
    },
  }
}

export async function getApiWorkspaceMembers(workspaceId: string) {
  return db
    .select({
      id: workspaceMembers.id,
      userId: workspaceMembers.userId,
      name: users.displayName,
      legalName: users.name,
      email: users.email,
      image: users.image,
      role: workspaceMembers.role,
      jobTitle: workspaceMembers.jobTitle,
      department: workspaceMembers.department,
      departmentId: workspaceMembers.departmentId,
      departmentName: departments.name,
      status: workspaceMembers.status,
      joinedAt: workspaceMembers.joinedAt,
    })
    .from(workspaceMembers)
    .innerJoin(users, eq(users.id, workspaceMembers.userId))
    .leftJoin(departments, eq(departments.id, workspaceMembers.departmentId))
    .where(eq(workspaceMembers.workspaceId, workspaceId))
    .orderBy(workspaceMembers.joinedAt)
    .limit(500)
}
