import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, count, sql, inArray } from 'drizzle-orm'
import { teamMemberRoleSchema } from '@/lib/schemas/enums'
import { db } from './db'
import {
  orgTeams,
  orgTeamMembers,
  workspaceMembers,
  departments,
  users,
} from './db/schema'
import { requireWorkspaceMember, requirePermission } from './workspace-auth'
import { hasMinRole } from './permissions'

// ── Schemas ──────────────────────────────────────────────────────────────────

const slugInput = z.object({ slug: z.string().min(1) })

const getTeamInput = z.object({
  slug: z.string().min(1),
  teamId: z.uuid(),
})

const createTeamInput = z.object({
  slug: z.string().min(1),
  name: z.string().min(1).max(255),
  description: z.string().max(2000).optional(),
})

const updateTeamInput = z.object({
  slug: z.string().min(1),
  teamId: z.uuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(2000).nullish(),
})

const teamIdInput = z.object({
  slug: z.string().min(1),
  teamId: z.uuid(),
})

const addTeamMemberInput = z.object({
  slug: z.string().min(1),
  teamId: z.uuid(),
  memberId: z.uuid(),
  role: teamMemberRoleSchema.optional(),
})

const removeTeamMemberInput = z.object({
  slug: z.string().min(1),
  teamId: z.uuid(),
  memberId: z.uuid(),
})

const setTeamLeadInput = z.object({
  slug: z.string().min(1),
  teamId: z.uuid(),
  memberId: z.uuid(),
})

const transferMemberInput = z.object({
  slug: z.string().min(1),
  memberId: z.uuid(),
  fromTeamId: z.uuid(),
  toTeamId: z.uuid(),
  mode: z.enum(['move', 'copy']),
})

// ── Helpers ──────────────────────────────────────────────────────────────────

async function requireTeamLeadOrAdmin(
  slug: string,
  teamId: string,
) {
  const { workspace, member, session, effectiveRole } = await requireWorkspaceMember(slug)
  if (hasMinRole(effectiveRole, 'workspace_admin')) {
    return { workspace, member, session, effectiveRole }
  }

  const [lead] = await db
    .select({ id: orgTeamMembers.id })
    .from(orgTeamMembers)
    .where(
      and(
        eq(orgTeamMembers.teamId, teamId),
        eq(orgTeamMembers.memberId, member.id),
        eq(orgTeamMembers.role, 'lead'),
      ),
    )
    .limit(1)

  if (!lead) throw new Error('Admin or team lead access required')
  return { workspace, member, session, effectiveRole }
}

async function requireAdminOrDeptHead(
  slug: string,
  memberId: string,
) {
  const { workspace, member: actor, session, effectiveRole } = await requireWorkspaceMember(slug)
  if (hasMinRole(effectiveRole, 'workspace_admin')) {
    return { workspace, member: actor, session, effectiveRole }
  }

  // Check if actor is a department head for the target member's department
  const [target] = await db
    .select({ departmentId: workspaceMembers.departmentId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.id, memberId),
        eq(workspaceMembers.workspaceId, workspace.id),
      ),
    )
    .limit(1)

  if (!target?.departmentId) {
    throw new Error('Admin or department head access required')
  }

  const [dept] = await db
    .select({ headMemberId: departments.headMemberId })
    .from(departments)
    .where(eq(departments.id, target.departmentId))
    .limit(1)

  if (!dept || dept.headMemberId !== actor.id) {
    throw new Error('Admin or department head access required')
  }

  return { workspace, member: actor, session, effectiveRole }
}

// ── Functions ────────────────────────────────────────────────────────────────

export const getTeams = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        id: orgTeams.id,
        name: orgTeams.name,
        description: orgTeams.description,
        isArchived: orgTeams.isArchived,
        visibility: orgTeams.visibility,
        memberCount: count(orgTeamMembers.id),
        createdAt: orgTeams.createdAt,
      })
      .from(orgTeams)
      .leftJoin(orgTeamMembers, eq(orgTeamMembers.teamId, orgTeams.id))
      .where(
        and(
          eq(orgTeams.workspaceId, workspace.id),
          eq(orgTeams.isArchived, false),
        ),
      )
      .groupBy(
        orgTeams.id,
        orgTeams.name,
        orgTeams.description,
        orgTeams.isArchived,
        orgTeams.visibility,
        orgTeams.createdAt,
      )
      .orderBy(orgTeams.name)

    // Get leads for each team
    const teamIds = rows.map((r) => r.id)
    if (teamIds.length === 0) return rows

    const leads = await db
      .select({
        teamId: orgTeamMembers.teamId,
        memberId: orgTeamMembers.memberId,
        userName: users.displayName,
        userImage: users.image,
      })
      .from(orgTeamMembers)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, orgTeamMembers.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          inArray(orgTeamMembers.teamId, teamIds),
          eq(orgTeamMembers.role, 'lead'),
        ),
      )

    const leadsByTeam = new Map<string, typeof leads>()
    for (const lead of leads) {
      const existing = leadsByTeam.get(lead.teamId) ?? []
      existing.push(lead)
      leadsByTeam.set(lead.teamId, existing)
    }

    return rows.map((r) => ({
      ...r,
      leads: leadsByTeam.get(r.id) ?? [],
    }))
  })

export const getTeam = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getTeamInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const [team] = await db
      .select()
      .from(orgTeams)
      .where(
        and(
          eq(orgTeams.id, data.teamId),
          eq(orgTeams.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!team) throw new Error('Team not found')

    const members = await db
      .select({
        id: orgTeamMembers.id,
        memberId: orgTeamMembers.memberId,
        role: orgTeamMembers.role,
        addedAt: orgTeamMembers.addedAt,
        userId: workspaceMembers.userId,
        workspaceRole: workspaceMembers.role,
        jobTitle: workspaceMembers.jobTitle,
        userName: users.displayName,
        userEmail: users.email,
        userImage: users.image,
      })
      .from(orgTeamMembers)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, orgTeamMembers.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(orgTeamMembers.teamId, data.teamId))
      .orderBy(users.displayName)

    return { ...team, members }
  })

export const createTeam = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createTeamInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requirePermission(data.slug, 'teams.manage')

    const [team] = await db
      .insert(orgTeams)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description,
        createdByMemberId: member.id,
      })
      .returning()

    return team
  })

export const updateTeam = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateTeamInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireTeamLeadOrAdmin(data.slug, data.teamId)

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.name !== undefined) updates.name = data.name
    if (data.description !== undefined) updates.description = data.description

    const [team] = await db
      .update(orgTeams)
      .set(updates)
      .where(
        and(
          eq(orgTeams.id, data.teamId),
          eq(orgTeams.workspaceId, workspace.id),
        ),
      )
      .returning()

    if (!team) throw new Error('Team not found')
    return team
  })

export const getArchivedTeams = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'teams.manage')

    const rows = await db
      .select({
        id: orgTeams.id,
        name: orgTeams.name,
        description: orgTeams.description,
        isArchived: orgTeams.isArchived,
        visibility: orgTeams.visibility,
        memberCount: count(orgTeamMembers.id),
        createdAt: orgTeams.createdAt,
      })
      .from(orgTeams)
      .leftJoin(orgTeamMembers, eq(orgTeamMembers.teamId, orgTeams.id))
      .where(
        and(
          eq(orgTeams.workspaceId, workspace.id),
          eq(orgTeams.isArchived, true),
        ),
      )
      .groupBy(
        orgTeams.id,
        orgTeams.name,
        orgTeams.description,
        orgTeams.isArchived,
        orgTeams.visibility,
        orgTeams.createdAt,
      )
      .orderBy(orgTeams.name)

    return rows
  })

export const unarchiveTeam = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => teamIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'teams.manage')

    const [team] = await db
      .update(orgTeams)
      .set({ isArchived: false, updatedAt: new Date() })
      .where(
        and(
          eq(orgTeams.id, data.teamId),
          eq(orgTeams.workspaceId, workspace.id),
        ),
      )
      .returning({ id: orgTeams.id })

    if (!team) throw new Error('Team not found')
    return { unarchived: true }
  })

export const archiveTeam = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => teamIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'teams.manage')

    const [team] = await db
      .update(orgTeams)
      .set({ isArchived: true, updatedAt: new Date() })
      .where(
        and(
          eq(orgTeams.id, data.teamId),
          eq(orgTeams.workspaceId, workspace.id),
        ),
      )
      .returning({ id: orgTeams.id })

    if (!team) throw new Error('Team not found')
    return { archived: true }
  })

export const deleteTeam = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => teamIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'teams.manage')

    const [deleted] = await db
      .delete(orgTeams)
      .where(
        and(
          eq(orgTeams.id, data.teamId),
          eq(orgTeams.workspaceId, workspace.id),
        ),
      )
      .returning({ id: orgTeams.id })

    if (!deleted) throw new Error('Team not found')
    return { deleted: true }
  })

export const addTeamMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addTeamMemberInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireTeamLeadOrAdmin(data.slug, data.teamId)

    // Verify the member belongs to this workspace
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

    if (!member) throw new Error('Member not found in this workspace')

    const [row] = await db
      .insert(orgTeamMembers)
      .values({
        teamId: data.teamId,
        memberId: data.memberId,
        role: data.role ?? 'member',
      })
      .onConflictDoNothing()
      .returning()

    if (!row) throw new Error('Member is already on this team')
    return row
  })

export const removeTeamMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => removeTeamMemberInput.parse(data))
  .handler(async ({ data }) => {
    await requireTeamLeadOrAdmin(data.slug, data.teamId)

    const [deleted] = await db
      .delete(orgTeamMembers)
      .where(
        and(
          eq(orgTeamMembers.teamId, data.teamId),
          eq(orgTeamMembers.memberId, data.memberId),
        ),
      )
      .returning({ id: orgTeamMembers.id })

    if (!deleted) throw new Error('Member not on this team')
    return { removed: true }
  })

export const setTeamLead = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => setTeamLeadInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'teams.manage')

    // Ensure the member is on this team, or add them
    const [existing] = await db
      .select({ id: orgTeamMembers.id })
      .from(orgTeamMembers)
      .where(
        and(
          eq(orgTeamMembers.teamId, data.teamId),
          eq(orgTeamMembers.memberId, data.memberId),
        ),
      )
      .limit(1)

    if (existing) {
      await db
        .update(orgTeamMembers)
        .set({ role: 'lead' })
        .where(eq(orgTeamMembers.id, existing.id))
    } else {
      // Verify they belong to the workspace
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

      if (!member) throw new Error('Member not found in this workspace')

      await db.insert(orgTeamMembers).values({
        teamId: data.teamId,
        memberId: data.memberId,
        role: 'lead',
      })
    }

    return { updated: true }
  })

export const removeTeamLead = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => setTeamLeadInput.parse(data))
  .handler(async ({ data }) => {
    await requirePermission(data.slug, 'teams.manage')

    const [updated] = await db
      .update(orgTeamMembers)
      .set({ role: 'member' })
      .where(
        and(
          eq(orgTeamMembers.teamId, data.teamId),
          eq(orgTeamMembers.memberId, data.memberId),
          eq(orgTeamMembers.role, 'lead'),
        ),
      )
      .returning({ id: orgTeamMembers.id })

    if (!updated) throw new Error('Member is not a lead of this team')
    return { updated: true }
  })

export const transferMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => transferMemberInput.parse(data))
  .handler(async ({ data }) => {
    await requireAdminOrDeptHead(data.slug, data.memberId)

    if (data.mode === 'move') {
      const [removed] = await db
        .delete(orgTeamMembers)
        .where(
          and(
            eq(orgTeamMembers.teamId, data.fromTeamId),
            eq(orgTeamMembers.memberId, data.memberId),
          ),
        )
        .returning({ id: orgTeamMembers.id })

      if (!removed) throw new Error('Member is not on the source team')
    }

    const [row] = await db
      .insert(orgTeamMembers)
      .values({
        teamId: data.toTeamId,
        memberId: data.memberId,
        role: 'member',
      })
      .onConflictDoNothing()
      .returning()

    if (!row && data.mode === 'copy') {
      throw new Error('Member is already on the target team')
    }

    return { transferred: true }
  })

export const getMyTeams = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const rows = await db
      .select({
        id: orgTeams.id,
        name: orgTeams.name,
        description: orgTeams.description,
        role: orgTeamMembers.role,
        memberCount: sql<number>`(
          SELECT count(*) FROM org_team_members otm
          WHERE otm.team_id = ${orgTeams.id}
        )`.as('member_count'),
      })
      .from(orgTeamMembers)
      .innerJoin(orgTeams, eq(orgTeams.id, orgTeamMembers.teamId))
      .where(
        and(
          eq(orgTeamMembers.memberId, member.id),
          eq(orgTeams.workspaceId, workspace.id),
          eq(orgTeams.isArchived, false),
        ),
      )
      .orderBy(orgTeams.name)

    return rows
  })
