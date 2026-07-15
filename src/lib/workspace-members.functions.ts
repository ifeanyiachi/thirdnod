import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, inArray } from 'drizzle-orm'
import { workspaceRoleSchema, slugInput } from '@/lib/schemas'
import { db } from './db'
import {
  workspaceMembers,
  departments,
  orgTeams,
  orgTeamMembers,
  users,
} from './db/schema'
import {
  requireWorkspaceMember,
  requireWorkspaceAdmin,
} from './workspace-auth'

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
  role: workspaceRoleSchema,
})

export const updateMemberRole = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateMemberRoleSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceAdmin(data.slug)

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

    return { updated: true }
  })

const removeMemberSchema = z.object({
  slug: z.string(),
  memberId: z.string(),
})

export const removeMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => removeMemberSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [target] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(and(eq(workspaceMembers.id, data.memberId), eq(workspaceMembers.workspaceId, workspace.id)))
      .limit(1)

    if (!target) throw new Error('Member not found')
    if (target.userId === workspace.ownerId) {
      throw new Error('Cannot remove the workspace owner')
    }

    await db
      .delete(workspaceMembers)
      .where(and(eq(workspaceMembers.id, data.memberId), eq(workspaceMembers.workspaceId, workspace.id)))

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
    const { workspace, session, member: actor } = await requireWorkspaceMember(data.slug)

    const targetMemberId = data.memberId
    const isSelfUpdate = !targetMemberId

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

    return { updated: true }
  })

export const leaveWorkspace = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceMember(data.slug)
    if (workspace.ownerId === session.user.id) {
      throw new Error('Owner cannot leave the workspace. Delete it or transfer ownership instead.')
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
