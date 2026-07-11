import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, sql, asc } from 'drizzle-orm'
import { slugInput } from '@/lib/schemas'
import { db } from './db'
import { workspaceMembers, users } from './db/schema'
import {
  requireWorkspaceMember,
  requireWorkspaceAdmin,
} from './workspace-auth'

const directoryInput = z.object({ slug: z.string().min(1), department: z.string().optional(), role: z.string().optional() })
const slugMemberIdInput = z.object({ slug: z.string().min(1), memberId: z.string().uuid() })

export const getDirectory = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => directoryInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const conditions = [eq(workspaceMembers.workspaceId, workspace.id)]
    if (data.department) {
      conditions.push(eq(workspaceMembers.department, data.department))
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
      .where(and(...conditions))
      .orderBy(asc(users.name))
      .limit(500)

    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      role: r.role,
      jobTitle: r.jobTitle,
      department: r.department,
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
        department: workspaceMembers.department,
        count: sql<number>`count(*)`.as('member_count'),
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          sql`${workspaceMembers.department} IS NOT NULL`,
        ),
      )
      .groupBy(workspaceMembers.department)
      .orderBy(asc(workspaceMembers.department))

    return rows.map((r) => ({
      department: r.department!,
      memberCount: Number(r.count),
    }))
  })

const updateMemberAdminProfileSchema = z.object({
  slug: z.string(),
  memberId: z.string().uuid(),
  jobTitle: z.string().max(255).nullish(),
  department: z.string().max(255).nullish(),
  dateOfBirth: z.string().nullish(),
  employmentStartDate: z.string().nullish(),
  managerMemberId: z.string().uuid().nullish(),
})

export const updateMemberAdminProfile = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateMemberAdminProfileSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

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

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.jobTitle !== undefined) updates.jobTitle = data.jobTitle
    if (data.department !== undefined) updates.department = data.department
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
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [row] = await db
      .select({
        id: workspaceMembers.id,
        jobTitle: workspaceMembers.jobTitle,
        department: workspaceMembers.department,
        managerMemberId: workspaceMembers.managerMemberId,
        dateOfBirth: workspaceMembers.dateOfBirth,
        employmentStartDate: workspaceMembers.employmentStartDate,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!row) throw new Error('Member not found')
    return row
  })
