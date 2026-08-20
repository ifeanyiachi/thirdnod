import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, asc, count } from 'drizzle-orm'
import { slugInput } from '@/lib/schemas'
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
  requirePermission,
} from './workspace-auth'

const directoryInput = z.object({
  slug: z.string().min(1),
  departmentId: z.uuid().optional(),
  teamId: z.uuid().optional(),
  role: z.string().optional(),
})
const slugMemberIdInput = z.object({ slug: z.string().min(1), memberId: z.uuid() })

export const getDirectory = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => directoryInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    let memberIdsByTeam: Set<string> | null = null
    if (data.teamId) {
      const teamMemberRows = await db
        .select({ memberId: orgTeamMembers.memberId })
        .from(orgTeamMembers)
        .where(eq(orgTeamMembers.teamId, data.teamId))
      memberIdsByTeam = new Set(teamMemberRows.map((r) => r.memberId))
    }

    const conditions = [eq(workspaceMembers.workspaceId, workspace.id)]
    if (data.departmentId) {
      conditions.push(eq(workspaceMembers.departmentId, data.departmentId))
    }
    if (data.role) {
      conditions.push(
        eq(workspaceMembers.role, data.role as 'workspace_admin' | 'manager' | 'member'),
      )
    }

    const rows = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        jobTitle: workspaceMembers.jobTitle,
        department: workspaceMembers.department,
        departmentId: workspaceMembers.departmentId,
        departmentName: departments.name,
        status: workspaceMembers.status,
        managerMemberId: workspaceMembers.managerMemberId,
        joinedAt: workspaceMembers.joinedAt,
        userName: users.displayName,
        userNameFallback: users.name,
        userEmail: users.email,
        userImage: users.image,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .leftJoin(departments, eq(departments.id, workspaceMembers.departmentId))
      .where(and(...conditions))
      .orderBy(asc(users.name))
      .limit(500)

    let filtered = rows
    if (memberIdsByTeam) {
      filtered = rows.filter((r) => memberIdsByTeam!.has(r.id))
    }

    return filtered.map((r) => ({
      id: r.id,
      userId: r.userId,
      role: r.role,
      jobTitle: r.jobTitle,
      department: r.department,
      departmentId: r.departmentId,
      departmentName: r.departmentName,
      status: r.status,
      managerMemberId: r.managerMemberId,
      joinedAt: r.joinedAt,
      userName: r.userName || r.userNameFallback || null,
      userEmail: r.userEmail,
      userImage: r.userImage,
    }))
  })

export const listDepartments = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        id: departments.id,
        name: departments.name,
        memberCount: count(workspaceMembers.id),
      })
      .from(departments)
      .leftJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.departmentId, departments.id),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .where(eq(departments.workspaceId, workspace.id))
      .groupBy(departments.id, departments.name)
      .orderBy(asc(departments.name))

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      memberCount: Number(r.memberCount),
    }))
  })

export const listTeamsForFilter = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        id: orgTeams.id,
        name: orgTeams.name,
        memberCount: count(orgTeamMembers.id),
      })
      .from(orgTeams)
      .leftJoin(orgTeamMembers, eq(orgTeamMembers.teamId, orgTeams.id))
      .where(
        and(
          eq(orgTeams.workspaceId, workspace.id),
          eq(orgTeams.isArchived, false),
        ),
      )
      .groupBy(orgTeams.id, orgTeams.name)
      .orderBy(asc(orgTeams.name))

    return rows.map((r) => ({
      id: r.id,
      name: r.name,
      memberCount: Number(r.memberCount),
    }))
  })

const updateMemberAdminProfileSchema = z.object({
  slug: z.string(),
  memberId: z.uuid(),
  jobTitle: z.string().max(255).nullish(),
  department: z.string().max(255).nullish(),
  departmentId: z.uuid().nullish(),
  dateOfBirth: z.string().nullish(),
  employmentStartDate: z.string().nullish(),
  managerMemberId: z.uuid().nullish(),
})

export const updateMemberAdminProfile = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateMemberAdminProfileSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'directory.update')

    const [target] = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!target) throw new Error('Member not found')

    if (data.managerMemberId) {
      if (data.managerMemberId === data.memberId) {
        throw new Error('A member cannot be their own manager')
      }
      const [manager] = await db
        .select({ id: workspaceMembers.id })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.id, data.managerMemberId),
            eq(workspaceMembers.workspaceId, workspace.id),
          ),
        )
        .limit(1)

      if (!manager) throw new Error('Manager not found in this workspace')
    }

    if (data.departmentId) {
      const [dept] = await db
        .select({ id: departments.id })
        .from(departments)
        .where(
          and(
            eq(departments.id, data.departmentId),
            eq(departments.workspaceId, workspace.id),
          ),
        )
        .limit(1)
      if (!dept) throw new Error('Department not found in this workspace')
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.jobTitle !== undefined) updates.jobTitle = data.jobTitle
    if (data.department !== undefined) updates.department = data.department
    if (data.departmentId !== undefined) updates.departmentId = data.departmentId
    if (data.dateOfBirth !== undefined) updates.dateOfBirth = data.dateOfBirth
    if (data.employmentStartDate !== undefined)
      updates.employmentStartDate = data.employmentStartDate
    if (data.managerMemberId !== undefined)
      updates.managerMemberId = data.managerMemberId

    await db
      .update(workspaceMembers)
      .set(updates)
      .where(eq(workspaceMembers.id, data.memberId))

    return { updated: true }
  })

// ── Get single member's admin-editable profile ──────────────────────────

export const getMemberAdminProfile = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugMemberIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'directory.update')

    const [row] = await db
      .select({
        id: workspaceMembers.id,
        jobTitle: workspaceMembers.jobTitle,
        department: workspaceMembers.department,
        departmentId: workspaceMembers.departmentId,
        departmentName: departments.name,
        managerMemberId: workspaceMembers.managerMemberId,
        dateOfBirth: workspaceMembers.dateOfBirth,
        employmentStartDate: workspaceMembers.employmentStartDate,
      })
      .from(workspaceMembers)
      .leftJoin(departments, eq(departments.id, workspaceMembers.departmentId))
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!row) throw new Error('Member not found')

    const teamRows = await db
      .select({
        teamId: orgTeamMembers.teamId,
        teamName: orgTeams.name,
        role: orgTeamMembers.role,
      })
      .from(orgTeamMembers)
      .innerJoin(orgTeams, eq(orgTeams.id, orgTeamMembers.teamId))
      .where(
        and(
          eq(orgTeamMembers.memberId, data.memberId),
          eq(orgTeams.isArchived, false),
        ),
      )

    return {
      ...row,
      teams: teamRows.map((t) => ({
        teamId: t.teamId,
        teamName: t.teamName,
        role: t.role,
      })),
    }
  })
