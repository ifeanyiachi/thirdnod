import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { workspaces, workspaceMembers } from './workspaces'

export const departments = pgTable(
  'departments',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    headMemberId: uuid('head_member_id').references(
      () => workspaceMembers.id,
      { onDelete: 'set null' },
    ),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_department_name').on(t.workspaceId, t.name),
    index('idx_departments_workspace').on(t.workspaceId),
    index('idx_departments_head').on(t.headMemberId),
  ],
)
