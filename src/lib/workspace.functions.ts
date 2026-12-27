import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc } from 'drizzle-orm'
import { slugInput } from '@/lib/schemas'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  workspaces,
  workspaceMembers,
  departments,
  orgTeams,
  orgTeamMembers,
} from './db/schema'
import { generateSlug } from './slug'
import { sanitizeFilename, replaceExtension, resizeSquare, storeInR2 } from './services/storage'
import { requirePermission } from './workspace-auth'
import { enqueueCacheInvalidation } from './cache-events'
import { kickQueue } from './queue-kick'
import { getOrSetCached } from './cache'

const WORKSPACE_SETTINGS_TTL_MS = 15_000

async function getCachedWorkspaceSettings(workspaceId: string) {
  return getOrSetCached({
    namespace: 'workspace_settings',
    key: workspaceId,
    ttlMs: WORKSPACE_SETTINGS_TTL_MS,
    loader: async () => {
      const [settings] = await db
        .select({
          name: workspaces.name,
          slug: workspaces.slug,
          logoUrl: workspaces.logoUrl,
          description: workspaces.description,
          brandColor: workspaces.brandColor,
          subscriptionPlan: workspaces.subscriptionPlan,
          subscriptionStatus: workspaces.subscriptionStatus,
          maxSeats: workspaces.maxSeats,
          currencyCode: workspaces.currencyCode,
          allowPublicWall: workspaces.allowPublicWall,
          showLeaderboard: workspaces.showLeaderboard,
          joinLinkEnabled: workspaces.joinLinkEnabled,
          joinLinkToken: workspaces.joinLinkToken,
          defaultJoinRole: workspaces.defaultJoinRole,
          allowedEmailDomains: workspaces.allowedEmailDomains,
          recognitionMode: workspaces.recognitionMode,
          pointValue: workspaces.pointValue,
          monthlyPointsAllowance: workspaces.monthlyPointsAllowance,
          voteCostMode: workspaces.voteCostMode,
          maxVotesPerRecognition: workspaces.maxVotesPerRecognition,
          pointsExpireMonths: workspaces.pointsExpireMonths,
          peerRecognitionPointsRequirement: workspaces.peerRecognitionPointsRequirement,
          dashboardConfig: workspaces.dashboardConfig,
          giftBudgetPeriod: workspaces.giftBudgetPeriod,
          autoCelebrateBirthdays: workspaces.autoCelebrateBirthdays,
          autoCelebrateAnniversaries: workspaces.autoCelebrateAnniversaries,
          celebrationMode: workspaces.celebrationMode,
          allowMemberCardCreation: workspaces.allowMemberCardCreation,
          createdAt: workspaces.createdAt,
        })
        .from(workspaces)
        .where(eq(workspaces.id, workspaceId))
        .limit(1)
      return settings ?? null
    },
  })
}

export const getUserWorkspaces = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const rows = await db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        slug: workspaces.slug,
        logoUrl: workspaces.logoUrl,
        role: workspaceMembers.role,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(eq(workspaceMembers.userId, session.user.id))
      .orderBy(desc(workspaces.createdAt))
    return rows
  },
)

export const getWorkspaceSession = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const [row] = await db
      .select({
        workspace: {
          id: workspaces.id,
          ownerId: workspaces.ownerId,
        },
        member: {
          id: workspaceMembers.id,
          role: workspaceMembers.role,
          jobTitle: workspaceMembers.jobTitle,
          department: workspaceMembers.department,
          departmentId: workspaceMembers.departmentId,
          joinedAt: workspaceMembers.joinedAt,
          birthdayOptOut: workspaceMembers.birthdayOptOut,
        },
        departmentName: departments.name,
      })
      .from(workspaces)
      .innerJoin(
        workspaceMembers,
        and(
          eq(workspaceMembers.workspaceId, workspaces.id),
          eq(workspaceMembers.userId, session.user.id),
        ),
      )
      .leftJoin(departments, eq(departments.id, workspaceMembers.departmentId))
      .where(eq(workspaces.slug, data.slug))
      .limit(1)

    if (!row) return null
    const settings = await getCachedWorkspaceSettings(row.workspace.id)
    if (!settings) return null
    const workspace = {
      ...settings,
      id: row.workspace.id,
      ownerId: row.workspace.ownerId,
    }
    const isAdminOrOwner =
      row.member.role === 'workspace_admin' ||
      workspace.ownerId === session.user.id
    if (!isAdminOrOwner) {
      workspace.joinLinkToken = null
    }

    const teams = await db
      .select({
        teamId: orgTeamMembers.teamId,
        teamName: orgTeams.name,
        role: orgTeamMembers.role,
      })
      .from(orgTeamMembers)
      .innerJoin(orgTeams, eq(orgTeams.id, orgTeamMembers.teamId))
      .where(
        and(
          eq(orgTeamMembers.memberId, row.member.id),
          eq(orgTeams.isArchived, false),
        ),
      )
      .orderBy(orgTeams.name)

    return {
      workspace,
      member: {
        ...row.member,
        departmentName: row.departmentName,
        teams,
      },
    }
  })

const createWorkspaceSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
})

export const createWorkspace = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createWorkspaceSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const slug = generateSlug(data.name, 4)

    const [workspace] = await db
      .insert(workspaces)
      .values({
        name: data.name,
        slug,
        ownerId: session.user.id,
        description: data.description ?? null,
      })
      .returning()

    await db.insert(workspaceMembers).values({
      workspaceId: workspace!.id,
      userId: session.user.id,
      role: 'owner',
    })

    return { workspace: workspace! }
  })

const updateWorkspaceSchema = z.object({
  slug: z.string(),
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).optional(),
  brandColor: z.string().max(7).optional(),
  allowPublicWall: z.boolean().optional(),
  showLeaderboard: z.boolean().optional(),
  autoCelebrateBirthdays: z.boolean().optional(),
  autoCelebrateAnniversaries: z.boolean().optional(),
  celebrationMode: z.enum(['notify', 'auto_post']).optional(),
  allowMemberCardCreation: z.boolean().optional(),
  dashboardConfig: z.object({
    showNodsSent: z.boolean().optional(),
    showNodsReceived: z.boolean().optional(),
    showTotalRecognition: z.boolean().optional(),
    showMemberCount: z.boolean().optional(),
    showUpcomingMilestones: z.boolean().optional(),
    showMilestoneLeaderboard: z.boolean().optional(),
    showRecentNods: z.boolean().optional(),
  }).optional(),
})

export const updateWorkspace = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateWorkspaceSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'workspace.update')

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.name !== undefined) updates.name = data.name
    if (data.description !== undefined) updates.description = data.description
    if (data.brandColor !== undefined) updates.brandColor = data.brandColor
    if (data.allowPublicWall !== undefined) updates.allowPublicWall = data.allowPublicWall
    if (data.showLeaderboard !== undefined) updates.showLeaderboard = data.showLeaderboard
    if (data.autoCelebrateBirthdays !== undefined) updates.autoCelebrateBirthdays = data.autoCelebrateBirthdays
    if (data.autoCelebrateAnniversaries !== undefined) updates.autoCelebrateAnniversaries = data.autoCelebrateAnniversaries
    if (data.celebrationMode !== undefined) updates.celebrationMode = data.celebrationMode
    if (data.allowMemberCardCreation !== undefined) updates.allowMemberCardCreation = data.allowMemberCardCreation
    if (data.dashboardConfig !== undefined) updates.dashboardConfig = data.dashboardConfig

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(workspaces)
        .set(updates)
        .where(eq(workspaces.id, workspace.id))
        .returning()

      await enqueueCacheInvalidation({
        namespace: 'workspace_settings',
        key: workspace.id,
        reason: 'workspace.updated',
        aggregateType: 'workspace',
        aggregateId: workspace.id,
      }, tx)
      return row
    })
    kickQueue()

    return { workspace: updated! }
  })

const ALLOWED_LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_LOGO_MB = 5

export const uploadWorkspaceLogo = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const slug = formData.get('slug') as string | null
    if (!slug) throw new Error('Missing workspace slug')
    const { workspace } = await requirePermission(slug, 'workspace.update')

    const file = formData.get('file') as File | null
    if (!file) throw new Error('Missing file')
    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      throw new Error(`File type not allowed: ${file.type}`)
    }
    if (file.size > MAX_LOGO_MB * 1024 * 1024) {
      throw new Error(`File too large (max ${MAX_LOGO_MB}MB)`)
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer())
    const resized = await resizeSquare(rawBuffer, 256)

    const baseName = sanitizeFilename(replaceExtension(file.name, '.webp'))
    const key = `workspace-logos/${Date.now()}-${baseName}`
    const publicUrl = await storeInR2(key, resized, 'image/webp')

    await db.transaction(async (tx) => {
      await tx
        .update(workspaces)
        .set({ logoUrl: publicUrl, updatedAt: new Date() })
        .where(eq(workspaces.id, workspace.id))
      await enqueueCacheInvalidation({
        namespace: 'workspace_settings',
        key: workspace.id,
        reason: 'workspace.logo.updated',
        aggregateType: 'workspace',
        aggregateId: workspace.id,
      }, tx)
    })
    kickQueue()

    return { publicUrl }
  })

const deleteWorkspaceSchema = z.object({
  slug: z.string(),
  confirmation: z.literal('DELETE'),
})

export const deleteWorkspace = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteWorkspaceSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'workspace.delete')
    await db.delete(workspaces).where(eq(workspaces.id, workspace.id))
    return { deleted: true }
  })
