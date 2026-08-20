import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, sql, asc } from 'drizzle-orm'
import { db } from './db'
import {
  projects,
  projectTasks,
  projectTaskComments,
  projectMembers,
  workspaceMembers,
  users,
} from './db/schema'
import { requireWorkspaceMember, requireWorkspaceManager } from './workspace-auth'
import { hasMinRole, type WorkspaceRole } from './permissions'

const projectInput = z.object({
  slug: z.string(),
  status: z.enum(['active', 'completed', 'archived', 'on_hold']).optional(),
  departmentId: z.uuid().optional(),
  teamId: z.uuid().optional(),
})

// ── Projects CRUD ──────────────────────────────────────────────────────

export const listProjects = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => projectInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member, effectiveRole } = await requireWorkspaceMember(data.slug)

    const isAdmin = hasMinRole(effectiveRole, 'workspace_admin')

    const rows = await db.execute<{
      id: string
      name: string
      description: string | null
      status: string
      priority: string
      owner_id: string
      owner_name: string | null
      owner_image: string | null
      department_id: string | null
      team_id: string | null
      start_date: string | null
      due_date: string | null
      completed_at: string | null
      created_at: string
      total_tasks: string
      done_tasks: string
      member_count: string
    }>(sql`
      SELECT
        p.id,
        p.name,
        p.description,
        p.status,
        p.priority,
        p."owner_id",
        u.name AS owner_name,
        u.image AS owner_image,
        p."department_id",
        p."team_id",
        p."start_date",
        p."due_date",
        p."completed_at",
        p."created_at",
        (SELECT COUNT(*) FROM project_tasks pt WHERE pt."project_id" = p.id)::text AS total_tasks,
        (SELECT COUNT(*) FROM project_tasks pt WHERE pt."project_id" = p.id AND pt.status = 'done')::text AS done_tasks,
        (SELECT COUNT(*) FROM project_members pm WHERE pm."project_id" = p.id)::text AS member_count
      FROM projects p
      INNER JOIN workspace_members wm ON wm.id = p."owner_id"
      INNER JOIN users u ON u.id = wm."user_id"
      WHERE p."workspace_id" = ${workspace.id}
        ${data.status ? sql`AND p.status = ${data.status}` : sql``}
        ${data.departmentId ? sql`AND p."department_id" = ${data.departmentId}` : sql``}
        ${data.teamId ? sql`AND p."team_id" = ${data.teamId}` : sql``}
        ${isAdmin ? sql`` : sql`AND (
          p."owner_id" = ${member.id}
          OR EXISTS (SELECT 1 FROM project_members pm2 WHERE pm2."project_id" = p.id AND pm2."member_id" = ${member.id})
        )`}
      ORDER BY
        CASE p.status WHEN 'active' THEN 0 WHEN 'on_hold' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END,
        p."created_at" DESC
    `)

    return rows.rows.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      status: r.status as 'active' | 'completed' | 'archived' | 'on_hold',
      priority: r.priority as 'low' | 'medium' | 'high' | 'urgent',
      ownerId: r.owner_id,
      ownerName: r.owner_name,
      ownerImage: r.owner_image,
      departmentId: r.department_id,
      teamId: r.team_id,
      startDate: r.start_date,
      dueDate: r.due_date,
      completedAt: r.completed_at,
      createdAt: r.created_at,
      totalTasks: parseInt(r.total_tasks, 10),
      doneTasks: parseInt(r.done_tasks, 10),
      memberCount: parseInt(r.member_count, 10),
    }))
  })

const projectIdInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
})

export const getProject = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => projectIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member, effectiveRole } = await requireWorkspaceMember(data.slug)

    const [project] = await db
      .select()
      .from(projects)
      .where(
        and(
          eq(projects.id, data.projectId),
          eq(projects.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!project) throw new Error('Project not found')

    const isAdmin = hasMinRole(effectiveRole, 'workspace_admin')
    const isOwner = project.ownerId === member.id

    if (!isAdmin && !isOwner) {
      const [membership] = await db
        .select()
        .from(projectMembers)
        .where(
          and(
            eq(projectMembers.projectId, data.projectId),
            eq(projectMembers.memberId, member.id),
          ),
        )
        .limit(1)
      if (!membership) throw new Error('Access denied')
    }

    const [tasks, members, owner] = await Promise.all([
      db
        .select({
          id: projectTasks.id,
          title: projectTasks.title,
          description: projectTasks.description,
          status: projectTasks.status,
          priority: projectTasks.priority,
          assigneeId: projectTasks.assigneeId,
          reporterId: projectTasks.reporterId,
          dueDate: projectTasks.dueDate,
          completedAt: projectTasks.completedAt,
          sortOrder: projectTasks.sortOrder,
          createdAt: projectTasks.createdAt,
          assigneeName: users.name,
          assigneeImage: users.image,
        })
        .from(projectTasks)
        .leftJoin(workspaceMembers, eq(workspaceMembers.id, projectTasks.assigneeId))
        .leftJoin(users, eq(users.id, workspaceMembers.userId))
        .where(eq(projectTasks.projectId, data.projectId))
        .orderBy(asc(projectTasks.sortOrder), asc(projectTasks.createdAt)),
      db
        .select({
          id: projectMembers.id,
          memberId: projectMembers.memberId,
          role: projectMembers.role,
          addedAt: projectMembers.addedAt,
          name: users.name,
          image: users.image,
        })
        .from(projectMembers)
        .innerJoin(workspaceMembers, eq(workspaceMembers.id, projectMembers.memberId))
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(eq(projectMembers.projectId, data.projectId)),
      db
        .select({ name: users.name, image: users.image })
        .from(workspaceMembers)
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .where(eq(workspaceMembers.id, project.ownerId))
        .limit(1),
    ])

    const totalTasks = tasks.length
    const doneTasks = tasks.filter((t) => t.status === 'done').length

    return {
      ...project,
      ownerName: owner[0]?.name ?? null,
      ownerImage: owner[0]?.image ?? null,
      tasks,
      members,
      totalTasks,
      doneTasks,
      canEdit: isAdmin || isOwner,
    }
  })

const createProjectInput = z.object({
  slug: z.string(),
  name: z.string().min(1).max(255),
  description: z.string().optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  departmentId: z.uuid().optional(),
  teamId: z.uuid().optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
})

export const createProject = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createProjectInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceManager(data.slug)

    const [project] = await db
      .insert(projects)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description,
        priority: data.priority ?? 'medium',
        ownerId: member.id,
        departmentId: data.departmentId,
        teamId: data.teamId,
        startDate: data.startDate,
        dueDate: data.dueDate,
      })
      .returning()

    await db.insert(projectMembers).values({
      projectId: project!.id,
      memberId: member.id,
      role: 'owner',
    })

    return project!
  })

const updateProjectInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().optional(),
  status: z.enum(['active', 'completed', 'archived', 'on_hold']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  departmentId: z.uuid().optional(),
  teamId: z.uuid().optional(),
  startDate: z.string().optional(),
  dueDate: z.string().optional(),
})

export const updateProject = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateProjectInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member, effectiveRole } = await requireWorkspaceMember(data.slug)
    await assertProjectAccess(data.projectId, workspace.id, member, effectiveRole)

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.name !== undefined) updates.name = data.name
    if (data.description !== undefined) updates.description = data.description
    if (data.status !== undefined) {
      updates.status = data.status
      if (data.status === 'completed') updates.completedAt = new Date()
    }
    if (data.priority !== undefined) updates.priority = data.priority
    if (data.departmentId !== undefined) updates.departmentId = data.departmentId
    if (data.teamId !== undefined) updates.teamId = data.teamId
    if (data.startDate !== undefined) updates.startDate = data.startDate
    if (data.dueDate !== undefined) updates.dueDate = data.dueDate

    await db.update(projects).set(updates).where(eq(projects.id, data.projectId))
    return { success: true }
  })

export const deleteProject = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => projectIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member, effectiveRole } = await requireWorkspaceMember(data.slug)
    await assertProjectAccess(data.projectId, workspace.id, member, effectiveRole)

    await db
      .update(projects)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(eq(projects.id, data.projectId))

    return { success: true }
  })

// ── Project Members ────────────────────────────────────────────────────

const addMemberInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  memberId: z.uuid(),
  role: z.enum(['owner', 'editor', 'viewer']).optional(),
})

export const addProjectMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addMemberInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member, effectiveRole } = await requireWorkspaceMember(data.slug)
    await assertProjectAccess(data.projectId, workspace.id, member, effectiveRole)

    await db
      .insert(projectMembers)
      .values({
        projectId: data.projectId,
        memberId: data.memberId,
        role: data.role ?? 'editor',
      })
      .onConflictDoNothing()

    return { success: true }
  })

const removeMemberInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  memberId: z.uuid(),
})

export const removeProjectMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => removeMemberInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace, member, effectiveRole } = await requireWorkspaceMember(data.slug)
    await assertProjectAccess(data.projectId, workspace.id, member, effectiveRole)

    await db
      .delete(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, data.projectId),
          eq(projectMembers.memberId, data.memberId),
        ),
      )

    return { success: true }
  })

// ── Tasks CRUD ─────────────────────────────────────────────────────────

const taskListInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  status: z.enum(['todo', 'in_progress', 'in_review', 'done', 'blocked']).optional(),
  assigneeId: z.uuid().optional(),
})

export const listProjectTasks = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => taskListInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const conditions = [
      eq(projectTasks.projectId, data.projectId),
    ]
    if (data.status) conditions.push(eq(projectTasks.status, data.status))
    if (data.assigneeId) conditions.push(eq(projectTasks.assigneeId, data.assigneeId))

    const rows = await db
      .select({
        id: projectTasks.id,
        title: projectTasks.title,
        description: projectTasks.description,
        status: projectTasks.status,
        priority: projectTasks.priority,
        assigneeId: projectTasks.assigneeId,
        dueDate: projectTasks.dueDate,
        sortOrder: projectTasks.sortOrder,
        createdAt: projectTasks.createdAt,
        assigneeName: users.name,
        assigneeImage: users.image,
      })
      .from(projectTasks)
      .innerJoin(projects, and(eq(projects.id, projectTasks.projectId), eq(projects.workspaceId, workspace.id)))
      .leftJoin(workspaceMembers, eq(workspaceMembers.id, projectTasks.assigneeId))
      .leftJoin(users, eq(users.id, workspaceMembers.userId))
      .where(and(...conditions))
      .orderBy(asc(projectTasks.sortOrder), asc(projectTasks.createdAt))

    return rows
  })

const createTaskInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  title: z.string().min(1).max(500),
  description: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'in_review', 'done', 'blocked']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assigneeId: z.uuid().optional(),
  dueDate: z.string().optional(),
})

export const createTask = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createTaskInput.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [maxOrder] = await db
      .select({ max: sql<number>`COALESCE(MAX(${projectTasks.sortOrder}), 0)` })
      .from(projectTasks)
      .where(eq(projectTasks.projectId, data.projectId))

    const [task] = await db
      .insert(projectTasks)
      .values({
        projectId: data.projectId,
        title: data.title,
        description: data.description,
        status: data.status ?? 'todo',
        priority: data.priority ?? 'medium',
        assigneeId: data.assigneeId,
        reporterId: member.id,
        dueDate: data.dueDate,
        sortOrder: (maxOrder?.max ?? 0) + 1,
      })
      .returning()

    return task!
  })

const updateTaskInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  taskId: z.uuid(),
  title: z.string().min(1).max(500).optional(),
  description: z.string().optional(),
  status: z.enum(['todo', 'in_progress', 'in_review', 'done', 'blocked']).optional(),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional(),
  assigneeId: z.uuid().nullable().optional(),
  dueDate: z.string().nullable().optional(),
})

export const updateTask = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateTaskInput.parse(data))
  .handler(async ({ data }) => {
    await requireWorkspaceMember(data.slug)

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.title !== undefined) updates.title = data.title
    if (data.description !== undefined) updates.description = data.description
    if (data.status !== undefined) {
      updates.status = data.status
      if (data.status === 'done') updates.completedAt = new Date()
      else updates.completedAt = null
    }
    if (data.priority !== undefined) updates.priority = data.priority
    if (data.assigneeId !== undefined) updates.assigneeId = data.assigneeId
    if (data.dueDate !== undefined) updates.dueDate = data.dueDate

    await db
      .update(projectTasks)
      .set(updates)
      .where(
        and(
          eq(projectTasks.id, data.taskId),
          eq(projectTasks.projectId, data.projectId),
        ),
      )

    return { success: true }
  })

export const deleteTask = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z.object({ slug: z.string(), projectId: z.uuid(), taskId: z.uuid() }).parse(data),
  )
  .handler(async ({ data }) => {
    await requireWorkspaceMember(data.slug)

    await db
      .delete(projectTasks)
      .where(
        and(
          eq(projectTasks.id, data.taskId),
          eq(projectTasks.projectId, data.projectId),
        ),
      )

    return { success: true }
  })

const reorderInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  taskIds: z.array(z.uuid()),
})

export const reorderTasks = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => reorderInput.parse(data))
  .handler(async ({ data }) => {
    await requireWorkspaceMember(data.slug)

    await Promise.all(
      data.taskIds.map((id, index) =>
        db
          .update(projectTasks)
          .set({ sortOrder: index, updatedAt: new Date() })
          .where(
            and(
              eq(projectTasks.id, id),
              eq(projectTasks.projectId, data.projectId),
            ),
          ),
      ),
    )

    return { success: true }
  })

// ── Task Comments ──────────────────────────────────────────────────────

const commentInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  taskId: z.uuid(),
  content: z.string().min(1),
})

export const addTaskComment = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => commentInput.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [comment] = await db
      .insert(projectTaskComments)
      .values({
        taskId: data.taskId,
        authorId: member.id,
        content: data.content,
      })
      .returning()

    return comment!
  })

const getCommentsInput = z.object({
  slug: z.string(),
  projectId: z.uuid(),
  taskId: z.uuid(),
})

export const getTaskComments = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getCommentsInput.parse(data))
  .handler(async ({ data }) => {
    await requireWorkspaceMember(data.slug)

    return db
      .select({
        id: projectTaskComments.id,
        content: projectTaskComments.content,
        createdAt: projectTaskComments.createdAt,
        authorName: users.name,
        authorImage: users.image,
      })
      .from(projectTaskComments)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, projectTaskComments.authorId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(projectTaskComments.taskId, data.taskId))
      .orderBy(asc(projectTaskComments.createdAt))
  })

// ── Dashboard Queries ──────────────────────────────────────────────────

export const getProjectStats = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const rows = await db.execute<{
      projects_owned: string
      tasks_assigned: string
      overdue_tasks: string
      tasks_done: string
      tasks_total: string
    }>(sql`
      SELECT
        (SELECT COUNT(*) FROM projects WHERE "owner_id" = ${member.id} AND "workspace_id" = ${workspace.id} AND status != 'archived')::text AS projects_owned,
        (SELECT COUNT(*) FROM project_tasks pt
          INNER JOIN projects p ON p.id = pt."project_id"
          WHERE pt."assignee_id" = ${member.id} AND p."workspace_id" = ${workspace.id}
          AND pt.status != 'done')::text AS tasks_assigned,
        (SELECT COUNT(*) FROM project_tasks pt
          INNER JOIN projects p ON p.id = pt."project_id"
          WHERE pt."assignee_id" = ${member.id} AND p."workspace_id" = ${workspace.id}
          AND pt.status != 'done' AND pt."due_date" IS NOT NULL AND pt."due_date" < CURRENT_DATE)::text AS overdue_tasks,
        (SELECT COUNT(*) FROM project_tasks pt
          INNER JOIN projects p ON p.id = pt."project_id"
          WHERE pt."assignee_id" = ${member.id} AND p."workspace_id" = ${workspace.id}
          AND pt.status = 'done')::text AS tasks_done,
        (SELECT COUNT(*) FROM project_tasks pt
          INNER JOIN projects p ON p.id = pt."project_id"
          WHERE pt."assignee_id" = ${member.id} AND p."workspace_id" = ${workspace.id})::text AS tasks_total
    `)

    const r = rows.rows[0]!
    const done = parseInt(r.tasks_done, 10)
    const total = parseInt(r.tasks_total, 10)

    return {
      projectsOwned: parseInt(r.projects_owned, 10),
      tasksAssigned: parseInt(r.tasks_assigned, 10),
      overdueTasks: parseInt(r.overdue_tasks, 10),
      completionRate: total > 0 ? Math.round((done / total) * 100) : 0,
    }
  })

export const getMyTasks = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => z.object({ slug: z.string() }).parse(data))
  .handler(async ({ data }) => {
    const { workspace, member } = await requireWorkspaceMember(data.slug)

    const rows = await db.execute<{
      id: string
      title: string
      status: string
      priority: string
      due_date: string | null
      project_id: string
      project_name: string
    }>(sql`
      SELECT
        pt.id,
        pt.title,
        pt.status,
        pt.priority,
        pt."due_date",
        p.id AS project_id,
        p.name AS project_name
      FROM project_tasks pt
      INNER JOIN projects p ON p.id = pt."project_id"
      WHERE pt."assignee_id" = ${member.id}
        AND p."workspace_id" = ${workspace.id}
        AND pt.status != 'done'
      ORDER BY
        CASE WHEN pt."due_date" IS NOT NULL AND pt."due_date" < CURRENT_DATE THEN 0 ELSE 1 END,
        pt."due_date" ASC NULLS LAST,
        CASE pt.priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END
      LIMIT 5
    `)

    return rows.rows.map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      priority: r.priority,
      dueDate: r.due_date,
      projectId: r.project_id,
      projectName: r.project_name,
      isOverdue: r.due_date ? new Date(r.due_date) < new Date() : false,
    }))
  })

// ── Helpers ────────────────────────────────────────────────────────────

async function assertProjectAccess(
  projectId: string,
  workspaceId: string,
  member: { id: string; role: string | null },
  effectiveRole: WorkspaceRole,
) {
  if (hasMinRole(effectiveRole, 'workspace_admin')) return

  const [project] = await db
    .select({ ownerId: projects.ownerId })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.workspaceId, workspaceId)))
    .limit(1)

  if (!project) throw new Error('Project not found')
  if (project.ownerId === member.id) return

  throw new Error('Only the project owner or admin can perform this action')
}
