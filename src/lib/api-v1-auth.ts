import { and, eq } from 'drizzle-orm'
import { auth } from './auth'
import { db } from './db'
import { departments, users, workspaceMembers, workspaces } from './db/schema'
import { effectiveRole, hasPermission, type Permission } from './permissions'

export async function getApiSession(request: Request) {
  return auth.api.getSession({ headers: request.headers })
}

export async function getApiWorkspaceAccess(
  request: Request,
  workspaceId: string,
  permission?: Permission,
) {
  const session = await getApiSession(request)
  if (!session?.user) return { status: 401 as const, session: null, workspace: null, member: null }

  const [row] = await db
    .select({
      workspace: {
        id: workspaces.id,
        name: workspaces.name,
        ownerId: workspaces.ownerId,
        recognitionMode: workspaces.recognitionMode,
      },
      member: {
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        status: workspaceMembers.status,
      },
    })
    .from(workspaces)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, workspaces.id),
        eq(workspaceMembers.userId, session.user.id),
      ),
    )
    .where(eq(workspaces.id, workspaceId))
    .limit(1)

  if (!row || row.member.status !== 'active') {
    return { status: 403 as const, session, workspace: null, member: null }
  }

  const role = effectiveRole(row.member.role ?? 'member', row.workspace.ownerId === session.user.id)
  if (permission && !hasPermission(role, permission)) {
    return { status: 403 as const, session, workspace: null, member: null }
  }

  return { status: 200 as const, session, workspace: row.workspace, member: { ...row.member, role } }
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
