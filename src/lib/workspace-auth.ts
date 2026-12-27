import { eq, and } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import { workspaces, workspaceMembers, departments, orgTeamMembers } from './db/schema'
import {
  effectiveRole,
  hasMinRole,
  hasPermission,
  type Permission,
  type StoredWorkspaceRole,
} from './permissions'

type MemberResult = Awaited<ReturnType<typeof queryWorkspaceMember>>

const pendingChecks = new Map<string, Promise<MemberResult>>()

async function queryWorkspaceMember(slug: string, userId: string) {
  const [row] = await db
    .select({
      workspace: {
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        ownerId: workspaces.ownerId,
        logoUrl: workspaces.logoUrl,
        description: workspaces.description,
        brandColor: workspaces.brandColor,
        subscriptionPlan: workspaces.subscriptionPlan,
        subscriptionStatus: workspaces.subscriptionStatus,
        maxSeats: workspaces.maxSeats,
        currencyCode: workspaces.currencyCode,
        allowPublicWall: workspaces.allowPublicWall,
        showLeaderboard: workspaces.showLeaderboard,
        joinLinkEnabled: workspaces.joinLinkEnabled,
        joinLinkToken: workspaces.joinLinkToken,
        defaultJoinRole: workspaces.defaultJoinRole,
        allowedEmailDomains: workspaces.allowedEmailDomains,
        recognitionMode: workspaces.recognitionMode,
        pointValue: workspaces.pointValue,
        monthlyPointsAllowance: workspaces.monthlyPointsAllowance,
        voteCostMode: workspaces.voteCostMode,
        maxVotesPerRecognition: workspaces.maxVotesPerRecognition,
        pointsExpireMonths: workspaces.pointsExpireMonths,
        peerRecognitionPointsRequirement: workspaces.peerRecognitionPointsRequirement,
        giftBudgetPeriod: workspaces.giftBudgetPeriod,
        autoCelebrateBirthdays: workspaces.autoCelebrateBirthdays,
        autoCelebrateAnniversaries: workspaces.autoCelebrateAnniversaries,
        celebrationMode: workspaces.celebrationMode,
        allowMemberCardCreation: workspaces.allowMemberCardCreation,
        engagementWeights: workspaces.engagementWeights,
        createdAt: workspaces.createdAt,
      },
      member: {
        id: workspaceMembers.id,
        role: workspaceMembers.role,
        jobTitle: workspaceMembers.jobTitle,
        department: workspaceMembers.department,
        status: workspaceMembers.status,
        joinedAt: workspaceMembers.joinedAt,
      },
    })
    .from(workspaces)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, workspaces.id),
        eq(workspaceMembers.userId, userId),
      ),
    )
    .where(eq(workspaces.slug, slug))
    .limit(1)

  if (!row) throw new Error('Not a workspace member')
  return row
}

export async function requireWorkspaceMember(slug: string) {
  const session = await ensureSession()
  const cacheKey = `${session.user.id}:${slug}`

  let row: MemberResult
  const existing = pendingChecks.get(cacheKey)
  if (existing) {
    row = await existing
  } else {
    const check = queryWorkspaceMember(slug, session.user.id)
    pendingChecks.set(cacheKey, check)
    // The caller handles a failure below. This copy of the promise has to as well, or it's unhandled.
    check.finally(() => pendingChecks.delete(cacheKey)).catch(() => {})
    row = await check
  }

  if (row.member.status !== 'active') throw new Error('Membership suspended')
  const role = effectiveRole(
    row.member.role as StoredWorkspaceRole,
    row.workspace.ownerId === session.user.id,
  )
  return { session, workspace: row.workspace, member: row.member, effectiveRole: role }
}

export async function requireWorkspaceAdmin(slug: string) {
  const result = await requireWorkspaceMember(slug)
  if (!hasMinRole(result.effectiveRole, 'workspace_admin')) {
    throw new Error('Admin access required')
  }
  return result
}

export async function requireWorkspaceManager(slug: string) {
  const result = await requireWorkspaceMember(slug)
  if (!hasMinRole(result.effectiveRole, 'manager')) {
    throw new Error('Manager or admin access required')
  }
  return result
}

export async function requirePermission(slug: string, permission: Permission) {
  const result = await requireWorkspaceMember(slug)
  if (!hasPermission(result.effectiveRole, permission)) {
    throw new Error('Insufficient permissions')
  }
  return result
}

export async function requireTeamLead(slug: string, teamId: string) {
  const result = await requireWorkspaceMember(slug)
  if (hasMinRole(result.effectiveRole, 'workspace_admin')) return result

  const [lead] = await db
    .select({ id: orgTeamMembers.id })
    .from(orgTeamMembers)
    .where(
      and(
        eq(orgTeamMembers.teamId, teamId),
        eq(orgTeamMembers.memberId, result.member.id),
        eq(orgTeamMembers.role, 'lead'),
      ),
    )
    .limit(1)

  if (!lead) throw new Error('Admin or team lead access required')
  return result
}

export async function requireDepartmentHead(slug: string, departmentId: string) {
  const result = await requireWorkspaceMember(slug)
  if (hasMinRole(result.effectiveRole, 'workspace_admin')) return result

  const [dept] = await db
    .select({ headMemberId: departments.headMemberId })
    .from(departments)
    .where(eq(departments.id, departmentId))
    .limit(1)

  if (!dept || dept.headMemberId !== result.member.id) {
    throw new Error('Admin or department head access required')
  }
  return result
}
