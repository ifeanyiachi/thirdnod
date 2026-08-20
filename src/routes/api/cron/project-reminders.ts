import { createFileRoute } from '@tanstack/react-router'
import { and, eq, sql, lte, ne } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  projects,
  projectTasks,
  workspaceMembers,
  workspaces,
  users,
  notifications,
} from '@/lib/db/schema'
import { createNotification } from '@/lib/notification.functions'
import { sendTaskOverdueEmail } from '@/lib/services/email-dispatch'

export const Route = createFileRoute('/api/cron/project-reminders')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        try {
          const result = await processProjectReminders()
          return Response.json(result)
        } catch (error) {
          console.error('Project reminders cron failed:', error)
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    },
  },
})

async function processProjectReminders() {
  const now = new Date()
  const todayStr = now.toISOString().split('T')[0]!

  const stats = {
    overdueNotified: 0,
    skipped: 0,
    processedAt: todayStr,
  }

  // Find overdue tasks (due_date < today, not done/blocked, has assignee)
  const overdueTasks = await db
    .select({
      taskId: projectTasks.id,
      taskTitle: projectTasks.title,
      dueDate: projectTasks.dueDate,
      assigneeId: projectTasks.assigneeId,
      projectId: projects.id,
      projectName: projects.name,
      ownerId: projects.ownerId,
      workspaceId: projects.workspaceId,
    })
    .from(projectTasks)
    .innerJoin(projects, eq(projects.id, projectTasks.projectId))
    .where(
      and(
        lte(projectTasks.dueDate, todayStr),
        ne(projectTasks.status, 'done'),
        ne(projectTasks.status, 'blocked'),
        sql`${projectTasks.assigneeId} is not null`,
        ne(projects.status, 'completed'),
        ne(projects.status, 'archived'),
      ),
    )

  for (const task of overdueTasks) {
    if (!task.assigneeId) continue

    // Get workspace info
    const [ws] = await db
      .select({ slug: workspaces.slug })
      .from(workspaces)
      .where(eq(workspaces.id, task.workspaceId))
      .limit(1)

    if (!ws) {
      stats.skipped++
      continue
    }

    // Get assignee user info
    const [assigneeMember] = await db
      .select({
        userId: workspaceMembers.userId,
      })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, task.assigneeId))
      .limit(1)

    if (!assigneeMember) {
      stats.skipped++
      continue
    }

    const [assigneeUser] = await db
      .select({ name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, assigneeMember.userId))
      .limit(1)

    if (!assigneeUser) {
      stats.skipped++
      continue
    }

    // Rate limit: don't send if we already notified about this task in the last 3 days
    const [recentNotif] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, assigneeMember.userId),
          eq(notifications.type, 'project_task_overdue'),
          sql`${notifications.createdAt} > now() - interval '3 days'`,
          sql`${notifications.data}->>'taskId' = ${task.taskId}`,
        ),
      )
      .limit(1)

    if (recentNotif) {
      stats.skipped++
      continue
    }

    // Notify assignee
    await createNotification({
      userId: assigneeMember.userId,
      type: 'project_task_overdue',
      title: `⚠️ "${task.taskTitle}" is overdue`,
      body: `This task in ${task.projectName} was due ${task.dueDate}.`,
      data: {
        workspaceSlug: ws.slug,
        projectId: task.projectId,
        taskId: task.taskId,
      },
    })

    sendTaskOverdueEmail({
      recipientEmail: assigneeUser.email,
      recipientName: assigneeUser.name ?? 'there',
      taskTitle: task.taskTitle,
      projectName: task.projectName,
      dueDate: task.dueDate!,
      workspaceSlug: ws.slug,
      projectId: task.projectId,
    }).catch(console.error)

    stats.overdueNotified++

    // Also notify project owner if different from assignee
    if (task.ownerId && task.ownerId !== task.assigneeId) {
      const [ownerMember] = await db
        .select({ userId: workspaceMembers.userId })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.id, task.ownerId))
        .limit(1)

      if (ownerMember) {
        const assigneeName = assigneeUser.name ?? 'A team member'

        await createNotification({
          userId: ownerMember.userId,
          type: 'project_task_overdue',
          title: `⚠️ "${task.taskTitle}" assigned to ${assigneeName} is overdue`,
          body: `This task in ${task.projectName} was due ${task.dueDate}.`,
          data: {
            workspaceSlug: ws.slug,
            projectId: task.projectId,
            taskId: task.taskId,
          },
        })
      }
    }
  }

  console.log(
    `[project-reminders] Overdue notified: ${stats.overdueNotified}, Skipped: ${stats.skipped}`,
  )

  return stats
}
