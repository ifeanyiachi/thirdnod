import {
  pgTable,
  uuid,
  varchar,
  text,
  date,
  timestamp,
  integer,
  index,
} from 'drizzle-orm/pg-core'
import {
  projectStatusEnum,
  projectPriorityEnum,
  taskStatusEnum,
  projectMemberRoleEnum,
} from './enums'
import { workspaces, workspaceMembers } from './workspaces'
import { departments } from './departments'
import { orgTeams } from './teams-org'

export const projects = pgTable(
  'projects',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    status: projectStatusEnum().default('active').notNull(),
    priority: projectPriorityEnum().default('medium').notNull(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    departmentId: uuid('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    teamId: uuid('team_id').references(() => orgTeams.id, {
      onDelete: 'set null',
    }),
    startDate: date('start_date'),
    dueDate: date('due_date'),
    completedAt: timestamp('completed_at'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_projects_workspace').on(t.workspaceId),
    index('idx_projects_owner').on(t.ownerId),
    index('idx_projects_status').on(t.workspaceId, t.status),
  ],
)

export const projectTasks = pgTable(
  'project_tasks',
  {
    id: uuid().primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    title: varchar({ length: 500 }).notNull(),
    description: text(),
    status: taskStatusEnum().default('todo').notNull(),
    priority: projectPriorityEnum().default('medium').notNull(),
    assigneeId: uuid('assignee_id').references(() => workspaceMembers.id, {
      onDelete: 'set null',
    }),
    reporterId: uuid('reporter_id').references(() => workspaceMembers.id, {
      onDelete: 'set null',
    }),
    dueDate: date('due_date'),
    completedAt: timestamp('completed_at'),
    sortOrder: integer('sort_order').default(0),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    index('idx_project_tasks_project').on(t.projectId),
    index('idx_project_tasks_assignee').on(t.assigneeId),
    index('idx_project_tasks_status').on(t.projectId, t.status),
  ],
)

export const projectTaskComments = pgTable(
  'project_task_comments',
  {
    id: uuid().primaryKey().defaultRandom(),
    taskId: uuid('task_id')
      .notNull()
      .references(() => projectTasks.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    content: text().notNull(),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (t) => [index('idx_project_task_comments_task').on(t.taskId)],
)

export const projectMembers = pgTable(
  'project_members',
  {
    id: uuid().primaryKey().defaultRandom(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    role: projectMemberRoleEnum().default('editor').notNull(),
    addedAt: timestamp('added_at').defaultNow(),
  },
  (t) => [
    index('idx_project_members_project').on(t.projectId),
    index('idx_project_members_member').on(t.memberId),
  ],
)
