import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core'
import { teamMemberRoleEnum } from './enums'
import { workspaces, workspaceMembers } from './workspaces'

export const orgTeams = pgTable(
  'org_teams',
  {
    id: uuid().primaryKey().defaultRandom(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    name: varchar({ length: 255 }).notNull(),
    description: text(),
    createdByMemberId: uuid('created_by_member_id').references(
      () => workspaceMembers.id,
      { onDelete: 'set null' },
    ),
    isArchived: boolean('is_archived').default(false),
    visibility: varchar({ length: 20 }).default('workspace'),
    createdAt: timestamp('created_at').defaultNow(),
    updatedAt: timestamp('updated_at').defaultNow(),
  },
  (t) => [
    unique('uq_org_team_name').on(t.workspaceId, t.name),
    index('idx_org_teams_workspace').on(t.workspaceId),
  ],
)

export const orgTeamMembers = pgTable(
  'org_team_members',
  {
    id: uuid().primaryKey().defaultRandom(),
    teamId: uuid('team_id')
      .notNull()
      .references(() => orgTeams.id, { onDelete: 'cascade' }),
    memberId: uuid('member_id')
      .notNull()
      .references(() => workspaceMembers.id, { onDelete: 'cascade' }),
    role: teamMemberRoleEnum().default('member'),
    addedAt: timestamp('added_at').defaultNow(),
  },
  (t) => [
    unique('uq_org_team_member').on(t.teamId, t.memberId),
    index('idx_org_team_members_team').on(t.teamId),
    index('idx_org_team_members_member').on(t.memberId),
  ],
)
