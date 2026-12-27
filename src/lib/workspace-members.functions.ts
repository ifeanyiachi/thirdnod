import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, inArray } from 'drizzle-orm'
import { assignableRoleSchema, slugInput } from '@/lib/schemas'
import { db } from './db'
import {
  workspaceMembers,
  departments,
  orgTeams,
  orgTeamMembers,
  users,
  memberDepartures,
} from './db/schema'
import {
  requireWorkspaceMember,
  requirePermission,
} from './workspace-auth'
import { hasPermission } from './permissions'
import { writeAuditLog } from './audit'

export const getWorkspaceMembers = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        jobTitle: workspaceMembers.jobTitle,
        department: workspaceMembers.department,
        departmentId: workspaceMembers.departmentId,
        departmentName: departments.name,
        managerMemberId: workspaceMembers.managerMemberId,
        status: workspaceMembers.status,
        joinedAt: workspaceMembers.joinedAt,
        userName: users.displayName,
        userEmail: users.email,
        userImage: users.image,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .leftJoin(departments, eq(departments.id, workspaceMembers.departmentId))
      .where(eq(workspaceMembers.workspaceId, workspace.id))
      .orderBy(workspaceMembers.joinedAt)
      .limit(500)

    const memberIds = rows.map((r) => r.id)
    if (memberIds.length === 0) return rows.map((r) => ({ ...r, teams: [] as { teamId: string; teamName: string; role: string | null }[] }))

    const teamRows = await db
      .select({
        memberId: orgTeamMembers.memberId,
        teamId: orgTeamMembers.teamId,
        teamName: orgTeams.name,
        role: orgTeamMembers.role,
      })
      .from(orgTeamMembers)
      .innerJoin(orgTeams, eq(orgTeams.id, orgTeamMembers.teamId))
      .where(
        and(
          inArray(orgTeamMembers.memberId, memberIds),
          eq(orgTeams.isArchived, false),
        ),
      )

    const teamsByMember = new Map<string, typeof teamRows>()
    for (const row of teamRows) {
      const existing = teamsByMember.get(row.memberId) ?? []
      existing.push(row)
      teamsByMember.set(row.memberId, existing)
    }

    return rows.map((r) => ({
      ...r,
      teams: (teamsByMember.get(r.id) ?? []).map((t) => ({
        teamId: t.teamId,
        teamName: t.teamName,
        role: t.role,
      })),
    }))
  })

const updateMemberRoleSchema = z.object({
  slug: z.string(),
  memberId: z.string(),
  role: assignableRoleSchema,
})

export const updateMemberRole = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateMemberRoleSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requirePermission(data.slug, 'members.manage')

    const [target] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.id, data.memberId), eq(workspaceMembers.workspaceId, workspace.id)))
      .limit(1)

    if (!target) throw new Error('Member not found')
    if (target.userId === session.user.id) {
      throw new Error('Cannot change your own role')
    }
    if (target.userId === workspace.ownerId) {
      throw new Error('Cannot change the owner role')
    }

    await db
      .update(workspaceMembers)
      .set({ role: data.role, updatedAt: new Date() })
      .where(and(eq(workspaceMembers.id, data.memberId), eq(workspaceMembers.workspaceId, workspace.id)))

    await writeAuditLog({
      actorUserId: session.user.id,
      workspaceId: workspace.id,
      action: 'member.role_updated',
      resourceType: 'workspace_member',
      resourceId: data.memberId,
      metadata: { role: data.role, targetUserId: target.userId },
    })

    return { updated: true }
  })

const removeMemberSchema = z.object({
  slug: z.string(),
  memberId: z.string(),
})

export const removeMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => removeMemberSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, session } = await requirePermission(data.slug, 'members.manage')

    const [target] = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        departmentId: workspaceMembers.departmentId,
        department: workspaceMembers.department,
        jobTitle: workspaceMembers.jobTitle,
        managerMemberId: workspaceMembers.managerMemberId,
        employmentStartDate: workspaceMembers.employmentStartDate,
        pointsEarnedLifetime: workspaceMembers.pointsEarnedLifetime,
        lastEngagementTier: workspaceMembers.lastEngagementTier,
      })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.id, data.memberId), eq(workspaceMembers.workspaceId, workspace.id)))
      .limit(1)

    if (!target) throw new Error('Member not found')
    if (target.userId === workspace.ownerId) {
      throw new Error('Cannot remove the workspace owner')
    }

    const now = new Date()
    const tenureMonths = target.employmentStartDate
      ? Math.floor((now.getTime() - new Date(target.employmentStartDate).getTime()) / (1000 * 60 * 60 * 24 * 30.44))
      : null

    await db.insert(memberDepartures).values({
      workspaceId: workspace.id,
      memberId: target.id,
      userId: target.userId,
      departureType: 'removed',
      departureDate: now.toISOString().slice(0, 10),
      departmentId: target.departmentId,
      departmentName: target.department,
      jobTitle: target.jobTitle,
      managerMemberId: target.managerMemberId,
      employmentStartDate: target.employmentStartDate,
      tenureMonths,
      pointsEarnedLifetime: target.pointsEarnedLifetime,
      lastEngagementTier: target.lastEngagementTier,
      recordedBy: session.user.id,
    })

    await db
      .delete(workspaceMembers)
      .where(and(eq(workspaceMembers.id, data.memberId), eq(workspaceMembers.workspaceId, workspace.id)))

    await writeAuditLog({
      actorUserId: session.user.id,
      workspaceId: workspace.id,
      action: 'member.removed',
      resourceType: 'workspace_member',
      resourceId: data.memberId,
      metadata: { targetUserId: target.userId },
    })

    return { removed: true }
  })

const updateMemberProfileSchema = z.object({
  slug: z.string(),
  memberId: z.string().optional(),
  jobTitle: z.string().max(255).optional(),
  department: z.string().max(255).optional(),
  departmentId: z.uuid().nullish(),
  workPhone: z.string().max(50).optional(),
})

export const updateMemberProfile = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateMemberProfileSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, session, member: actor, effectiveRole } = await requireWorkspaceMember(data.slug)

    const targetMemberId = data.memberId
    const isSelfUpdate = !targetMemberId

    // A department head may add people to their department (checked below), and nothing else.
    const editsProfile = data.jobTitle !== undefined || data.department !== undefined || data.workPhone !== undefined
    if (targetMemberId && targetMemberId !== actor.id && editsProfile && !hasPermission(effectiveRole, 'members.manage')) {
      throw new Error('Insufficient permissions')
    }

    if (targetMemberId && data.departmentId !== undefined) {
      if (actor.role !== 'workspace_admin') {
        if (data.departmentId) {
          const [dept] = await db
            .select({ headMemberId: departments.headMemberId })
            .from(departments)
            .where(
              and(
                eq(departments.id, data.departmentId),
                eq(departments.workspaceId, workspace.id),
              ),
            )
            .limit(1)

          if (!dept || dept.headMemberId !== actor.id) {
            throw new Error('Admin or department head access required')
          }
        } else {
          throw new Error('Admin access required to clear department')
        }
      }
    }

    if (isSelfUpdate && data.departmentId !== undefined) {
      throw new Error('Cannot set your own department. Ask an admin.')
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.jobTitle !== undefined) updates.jobTitle = data.jobTitle
    if (data.department !== undefined) updates.department = data.department
    if (data.workPhone !== undefined) updates.workPhone = data.workPhone
    if (data.departmentId !== undefined) updates.departmentId = data.departmentId

    if (isSelfUpdate) {
      await db
        .update(workspaceMembers)
        .set(updates)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.userId, session.user.id),
          ),
        )
    } else {
      const [updated] = await db
        .update(workspaceMembers)
        .set(updates)
        .where(
          and(
            eq(workspaceMembers.id, targetMemberId),
            eq(workspaceMembers.workspaceId, workspace.id),
          ),
        )
        .returning({ id: workspaceMembers.id })

      if (!updated) throw new Error('Member not found')
    }

    await writeAuditLog({
      actorUserId: session.user.id,
      workspaceId: workspace.id,
      action: isSelfUpdate ? 'member.profile_updated' : 'member.profile_updated_by_admin',
      resourceType: 'workspace_member',
      resourceId: targetMemberId ?? actor.id,
      metadata: { fields: Object.keys(updates).filter((field) => field !== 'updatedAt') },
    })

    return { updated: true }
  })

export const leaveWorkspace = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceMember(data.slug)
    if (workspace.ownerId === session.user.id) {
      throw new Error('Owner cannot leave the workspace. Delete it or transfer ownership instead.')
    }

    const [target] = await db
      .select({
        id: workspaceMembers.id,
        departmentId: workspaceMembers.departmentId,
        department: workspaceMembers.department,
        jobTitle: workspaceMembers.jobTitle,
        managerMemberId: workspaceMembers.managerMemberId,
        employmentStartDate: workspaceMembers.employmentStartDate,
        pointsEarnedLifetime: workspaceMembers.pointsEarnedLifetime,
        lastEngagementTier: workspaceMembers.lastEngagementTier,
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, member.id))
      .limit(1)

    if (target) {
      const now = new Date()
      const tenureMonths = target.employmentStartDate
        ? Math.floor((now.getTime() - new Date(target.employmentStartDate).getTime()) / (1000 * 60 * 60 * 24 * 30.44))
        : null

      await db.insert(memberDepartures).values({
        workspaceId: workspace.id,
        memberId: target.id,
        userId: session.user.id,
        departureType: 'resigned',
        departureDate: now.toISOString().slice(0, 10),
        departmentId: target.departmentId,
        departmentName: target.department,
        jobTitle: target.jobTitle,
        managerMemberId: target.managerMemberId,
        employmentStartDate: target.employmentStartDate,
        tenureMonths,
        pointsEarnedLifetime: target.pointsEarnedLifetime,
        lastEngagementTier: target.lastEngagementTier,
      })
    }

    await db
      .delete(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.userId, session.user.id),
        ),
      )

    return { left: true }
  })
