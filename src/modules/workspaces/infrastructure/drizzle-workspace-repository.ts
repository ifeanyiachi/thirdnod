import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  departments,
  orgTeams,
  users,
  workspaceMembers,
  workspaces,
} from '@/lib/db/schema'
import { asMemberId, asUserId, asWorkspaceId } from '../../shared/ids'
import type { StoredRole } from '../domain/access'
import type {
  MembershipRepository,
  WorkspaceDirectoryRepository,
} from '../application/contracts'

type WorkspaceDatabase = typeof db

export function createDrizzleMembershipRepository(
  database: WorkspaceDatabase = db,
): MembershipRepository {
  return {
    async findMembership(input) {
      const [row] = await database
        .select({
          memberId: workspaceMembers.id,
          userId: workspaceMembers.userId,
          role: workspaceMembers.role,
          status: workspaceMembers.status,
          ownerId: workspaces.ownerId,
        })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
        .where(
          and(
            eq(workspaceMembers.workspaceId, input.workspaceId),
            eq(workspaceMembers.userId, input.userId),
          ),
        )
        .limit(1)

      if (!row) return null

      return {
        memberId: asMemberId(row.memberId),
        userId: asUserId(row.userId),
        workspaceId: input.workspaceId,
        storedRole: (row.role ?? 'member') as StoredRole,
        status: row.status ?? 'active',
        isWorkspaceOwner: row.ownerId === row.userId,
      }
    },
  }
}

export function createDrizzleWorkspaceDirectoryRepository(
  database: WorkspaceDatabase = db,
): WorkspaceDirectoryRepository {
  return {
    async getWorkspace(input) {
      const [row] = await database
        .select({
          id: workspaces.id,
          name: workspaces.name,
          slug: workspaces.slug,
          ownerId: workspaces.ownerId,
          recognitionMode: workspaces.recognitionMode,
          currencyCode: workspaces.currencyCode,
          subscriptionPlan: workspaces.subscriptionPlan,
          subscriptionStatus: workspaces.subscriptionStatus,
        })
        .from(workspaces)
        .where(eq(workspaces.id, input.workspaceId))
        .limit(1)

      if (!row) return null
      return {
        id: asWorkspaceId(row.id),
        name: row.name,
        slug: row.slug,
        ownerId: asUserId(row.ownerId),
        recognitionMode: row.recognitionMode ?? null,
        currencyCode: row.currencyCode ?? null,
        subscriptionPlan: row.subscriptionPlan ?? null,
        subscriptionStatus: row.subscriptionStatus ?? null,
      }
    },

    async listMembers(input) {
      const rows = await database
        .select({
          memberId: workspaceMembers.id,
          userId: workspaceMembers.userId,
          name: users.displayName,
          legalName: users.name,
          email: users.email,
          role: workspaceMembers.role,
          status: workspaceMembers.status,
          jobTitle: workspaceMembers.jobTitle,
          departmentId: workspaceMembers.departmentId,
          departmentName: departments.name,
          ownerId: workspaces.ownerId,
        })
        .from(workspaceMembers)
        .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
        .innerJoin(users, eq(users.id, workspaceMembers.userId))
        .leftJoin(departments, eq(departments.id, workspaceMembers.departmentId))
        .where(eq(workspaceMembers.workspaceId, input.workspaceId))
        .orderBy(workspaceMembers.joinedAt)
        .limit(500)

      return rows.map((row) => {
        const storedRole = (row.role ?? 'member') as StoredRole
        const isOwner = row.ownerId === row.userId
        return {
          memberId: asMemberId(row.memberId),
          userId: asUserId(row.userId),
          name: row.name ?? row.legalName ?? null,
          email: row.email ?? null,
          role: storedRole === 'owner' || isOwner ? 'owner' : storedRole,
          status: row.status ?? 'active',
          jobTitle: row.jobTitle ?? null,
          departmentId: row.departmentId ?? null,
          departmentName: row.departmentName ?? null,
        }
      })
    },

    async listDepartments(input) {
      const rows = await database
        .select({
          id: departments.id,
          name: departments.name,
          description: departments.description,
          headMemberId: departments.headMemberId,
        })
        .from(departments)
        .where(eq(departments.workspaceId, input.workspaceId))
        .orderBy(departments.name)

      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description ?? null,
        headMemberId: row.headMemberId ? asMemberId(row.headMemberId) : null,
      }))
    },

    async listTeams(input) {
      const rows = await database
        .select({
          id: orgTeams.id,
          name: orgTeams.name,
          description: orgTeams.description,
          isArchived: orgTeams.isArchived,
          visibility: orgTeams.visibility,
        })
        .from(orgTeams)
        .where(eq(orgTeams.workspaceId, input.workspaceId))
        .orderBy(orgTeams.name)

      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description ?? null,
        isArchived: row.isArchived ?? false,
        visibility: row.visibility ?? null,
      }))
    },
  }
}
