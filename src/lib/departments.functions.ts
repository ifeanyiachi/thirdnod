import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, count, sql } from 'drizzle-orm'
import { db } from './db'
import { departments, workspaceMembers, users } from './db/schema'
import { requireWorkspaceMember, requirePermission } from './workspace-auth'
import { hasMinRole } from './permissions'

// ── Schemas ──────────────────────────────────────────────────────────────────

const slugInput = z.object({ slug: z.string().min(1) })

const getDepartmentInput = z.object({
  slug: z.string().min(1),
  departmentId: z.uuid(),
})

const createDepartmentInput = z.object({
  slug: z.string().min(1),
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
})

const updateDepartmentInput = z.object({
  slug: z.string().min(1),
  departmentId: z.uuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).nullish(),
})

const departmentIdInput = z.object({
  slug: z.string().min(1),
  departmentId: z.uuid(),
})

const setHeadInput = z.object({
  slug: z.string().min(1),
  departmentId: z.uuid(),
  memberId: z.uuid(),
})

const assignMemberInput = z.object({
  slug: z.string().min(1),
  memberId: z.uuid(),
  departmentId: z.uuid(),
})

const removeMemberDeptInput = z.object({
  slug: z.string().min(1),
  memberId: z.uuid(),
})

// ── Functions ────────────────────────────────────────────────────────────────

export const getDepartments = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        id: departments.id,
        name: departments.name,
        description: departments.description,
        headMemberId: departments.headMemberId,
        headName: users.displayName,
        headImage: users.image,
        memberCount: count(workspaceMembers.id),
        createdAt: departments.createdAt,
      })
      .from(departments)
      .leftJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.departmentId, departments.id),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .leftJoin(
        users,
        eq(
          users.id,
          sql`(SELECT wm2.user_id FROM workspace_members wm2 WHERE wm2.id = ${departments.headMemberId})`,
        ),
      )
      .where(eq(departments.workspaceId, workspace.id))
      .groupBy(
        departments.id,
        departments.name,
        departments.description,
        departments.headMemberId,
        departments.createdAt,
        users.displayName,
        users.image,
      )
      .orderBy(departments.name)

    return rows
  })

export const getDepartment = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getDepartmentInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const [dept] = await db
      .select()
      .from(departments)
      .where(
        and(
          eq(departments.id, data.departmentId),
          eq(departments.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!dept) throw new Error('Department not found')

    const members = await db
      .select({
        id: workspaceMembers.id,
        userId: workspaceMembers.userId,
        role: workspaceMembers.role,
        jobTitle: workspaceMembers.jobTitle,
        status: workspaceMembers.status,
        joinedAt: workspaceMembers.joinedAt,
        userName: users.displayName,
        userEmail: users.email,
        userImage: users.image,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.departmentId, data.departmentId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .orderBy(users.displayName)

    return { ...dept, members }
  })

export const createDepartment = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createDepartmentInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'departments.manage')

    const [dept] = await db
      .insert(departments)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description,
      })
      .returning()

    return dept
  })

export const updateDepartment = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateDepartmentInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'departments.manage')

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.name !== undefined) updates.name = data.name
    if (data.description !== undefined) updates.description = data.description

    const [dept] = await db
      .update(departments)
      .set(updates)
      .where(
        and(
          eq(departments.id, data.departmentId),
          eq(departments.workspaceId, workspace.id),
        ),
      )
      .returning()

    if (!dept) throw new Error('Department not found')
    return dept
  })

export const deleteDepartment = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => departmentIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'departments.manage')

    await db
      .update(workspaceMembers)
      .set({ departmentId: null, updatedAt: new Date() })
      .where(
        and(
          eq(workspaceMembers.departmentId, data.departmentId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )

    const [deleted] = await db
      .delete(departments)
      .where(
        and(
          eq(departments.id, data.departmentId),
          eq(departments.workspaceId, workspace.id),
        ),
      )
      .returning({ id: departments.id })

    if (!deleted) throw new Error('Department not found')
    return { deleted: true }
  })

export const setDepartmentHead = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => setHeadInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'departments.manage')

    const [member] = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!member) throw new Error('Member not found')

    await db
      .update(departments)
      .set({ headMemberId: data.memberId, updatedAt: new Date() })
      .where(
        and(
          eq(departments.id, data.departmentId),
          eq(departments.workspaceId, workspace.id),
        ),
      )

    // Auto-assign managerMemberId for all department members
    await db
      .update(workspaceMembers)
      .set({ managerMemberId: data.memberId, updatedAt: new Date() })
      .where(
        and(
          eq(workspaceMembers.departmentId, data.departmentId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )

    return { updated: true }
  })

export const removeDepartmentHead = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => departmentIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'departments.manage')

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

    if (!dept) throw new Error('Department not found')

    if (dept.headMemberId) {
      // Clear managerMemberId for members whose manager was the outgoing head
      await db
        .update(workspaceMembers)
        .set({ managerMemberId: null, updatedAt: new Date() })
        .where(
          and(
            eq(workspaceMembers.departmentId, data.departmentId),
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.managerMemberId, dept.headMemberId),
          ),
        )
    }

    await db
      .update(departments)
      .set({ headMemberId: null, updatedAt: new Date() })
      .where(
        and(
          eq(departments.id, data.departmentId),
          eq(departments.workspaceId, workspace.id),
        ),
      )

    return { updated: true }
  })

export const assignMemberDepartment = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => assignMemberInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member: actor, effectiveRole } = await requireWorkspaceMember(data.slug)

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

    if (!dept) throw new Error('Department not found')

    const isAdmin = hasMinRole(effectiveRole, 'workspace_admin')
    if (!isAdmin && dept.headMemberId !== actor.id) {
      throw new Error('Admin or department head access required')
    }

    const updates: Record<string, unknown> = {
      departmentId: data.departmentId,
      updatedAt: new Date(),
    }
    if (dept.headMemberId) {
      updates.managerMemberId = dept.headMemberId
    }

    const [updated] = await db
      .update(workspaceMembers)
      .set(updates)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .returning({ id: workspaceMembers.id })

    if (!updated) throw new Error('Member not found')
    return { updated: true }
  })

export const removeMemberFromDepartment = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => removeMemberDeptInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member: actor, effectiveRole } = await requireWorkspaceMember(data.slug)

    const [target] = await db
      .select({
        departmentId: workspaceMembers.departmentId,
        managerMemberId: workspaceMembers.managerMemberId,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!target) throw new Error('Member not found')
    if (!target.departmentId) throw new Error('Member has no department')

    const [dept] = await db
      .select({ headMemberId: departments.headMemberId })
      .from(departments)
      .where(eq(departments.id, target.departmentId))
      .limit(1)

    const isAdmin = hasMinRole(effectiveRole, 'workspace_admin')
    if (!isAdmin && (!dept || dept.headMemberId !== actor.id)) {
      throw new Error('Admin or department head access required')
    }

    const clearManager =
      target.managerMemberId &&
      dept?.headMemberId === target.managerMemberId

    const updates: Record<string, unknown> = {
      departmentId: null,
      updatedAt: new Date(),
    }
    if (clearManager) {
      updates.managerMemberId = null
    }

    await db
      .update(workspaceMembers)
      .set(updates)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )

    return { updated: true }
  })
