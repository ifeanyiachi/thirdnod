import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and } from 'drizzle-orm'
import { workspaceRoleSchema, slugInput } from '@/lib/schemas'
import { db } from './db'
import {
  workspaceMembers,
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
        managerMemberId: workspaceMembers.managerMemberId,
        status: workspaceMembers.status,
        joinedAt: workspaceMembers.joinedAt,
        userName: users.displayName,
        userEmail: users.email,
        userImage: users.image,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.workspaceId, workspace.id))
      .orderBy(workspaceMembers.joinedAt)
      .limit(500)
    return rows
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
  jobTitle: z.string().max(255).optional(),
  department: z.string().max(255).optional(),
  workPhone: z.string().max(50).optional(),
})

export const updateMemberProfile = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateMemberProfileSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace, session } = await requireWorkspaceMember(data.slug)

    await db
      .update(workspaceMembers)
      .set({
        jobTitle: data.jobTitle,
        department: data.department,
        workPhone: data.workPhone,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.userId, session.user.id),
        ),
      )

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
