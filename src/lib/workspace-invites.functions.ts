import { randomBytes } from 'node:crypto'
import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, count } from 'drizzle-orm'
import { assignableRoleSchema, slugInput } from '@/lib/schemas'
import { BRAND_COLOR } from './constants'
import { env } from './env'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  workspaces,
  workspaceMembers,
  workspaceInvitations,
  orgTeamMembers,
  users,
} from './db/schema'
import { sendEmail, escapeHtml } from './email'
import { requirePermission } from './workspace-auth'

function generateInviteToken(): string {
  return randomBytes(16).toString('base64url').slice(0, 22).toLowerCase()
}

const inviteMemberSchema = z.object({
  slug: z.string(),
  email: z.email(),
  role: assignableRoleSchema.default('member'),
  departmentId: z.uuid().optional(),
  teamIds: z.array(z.uuid()).max(20).optional(),
})

export const inviteMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => inviteMemberSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requirePermission(data.slug, 'invites.manage')

    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, data.email))
      .limit(1)

    if (existingUser) {
      const [existingMember] = await db
        .select({ id: workspaceMembers.id })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspace.id),
            eq(workspaceMembers.userId, existingUser.id),
          ),
        )
        .limit(1)

      if (existingMember) {
        throw new Error('This person is already a member of this workspace')
      }
    }

    const [existingInvite] = await db
      .select({ id: workspaceInvitations.id })
      .from(workspaceInvitations)
      .where(
        and(
          eq(workspaceInvitations.workspaceId, workspace.id),
          eq(workspaceInvitations.email, data.email),
          eq(workspaceInvitations.status, 'pending'),
        ),
      )
      .limit(1)

    if (existingInvite) {
      throw new Error('A pending invitation already exists for this email')
    }

    const token = generateInviteToken()
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    const [invitation] = await db
      .insert(workspaceInvitations)
      .values({
        workspaceId: workspace.id,
        invitedByUserId: session.user.id,
        email: data.email,
        role: data.role,
        departmentId: data.departmentId ?? null,
        teamIds: data.teamIds?.length ? data.teamIds : null,
        token,
        expiresAt,
      })
      .returning()

    const inviteUrl = `${env.APP_URL}/workspace-invite/${token}`

    sendEmail({
      to: data.email,
      subject: `You're invited to join ${workspace.name} on Thirdnod`,
      html: `
        <div style="font-family: 'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="margin: 0 0 16px;">You've been invited!</h2>
          <p style="color: #555; line-height: 1.6;">
            <strong>${escapeHtml(session.user.name || '')}</strong> has invited you to join
            <strong>${escapeHtml(workspace.name)}</strong> on Thirdnod as a <strong>${escapeHtml(data.role.replace('_', ' '))}</strong>.
          </p>
          <a href="${inviteUrl}"
             style="display: inline-block; margin-top: 16px; padding: 12px 24px; background: ${BRAND_COLOR}; color: #fff; text-decoration: none; border-radius: 9999px; font-weight: 500;">
            Accept Invitation
          </a>
          <p style="margin-top: 24px; color: #999; font-size: 13px;">
            This invitation expires in 7 days.
          </p>
        </div>
      `,
    }).catch(console.error)

    return { invitation: invitation! }
  })

const slugInvitationIdInput = z.object({ slug: z.string().min(1), invitationId: z.uuid() })
const tokenInput = z.object({ token: z.string().min(1) })

export const getWorkspaceInvitations = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'invites.manage')
    const rows = await db
      .select({
        id: workspaceInvitations.id,
        email: workspaceInvitations.email,
        role: workspaceInvitations.role,
        status: workspaceInvitations.status,
        expiresAt: workspaceInvitations.expiresAt,
        createdAt: workspaceInvitations.createdAt,
        inviterName: users.displayName,
      })
      .from(workspaceInvitations)
      .innerJoin(users, eq(users.id, workspaceInvitations.invitedByUserId))
      .where(
        and(
          eq(workspaceInvitations.workspaceId, workspace.id),
          eq(workspaceInvitations.status, 'pending'),
        ),
      )
      .orderBy(desc(workspaceInvitations.createdAt))
      .limit(500)
    return rows
  })

export const cancelInvitation = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => slugInvitationIdInput.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'invites.manage')
    await db
      .delete(workspaceInvitations)
      .where(
        and(
          eq(workspaceInvitations.id, data.invitationId),
          eq(workspaceInvitations.workspaceId, workspace.id),
        ),
      )
    return { cancelled: true }
  })

export const resendInvitation = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => slugInvitationIdInput.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requirePermission(data.slug, 'invites.manage')

    const [invitation] = await db
      .select()
      .from(workspaceInvitations)
      .where(
        and(
          eq(workspaceInvitations.id, data.invitationId),
          eq(workspaceInvitations.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!invitation) throw new Error('Invitation not found')

    const newToken = generateInviteToken()
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    await db
      .update(workspaceInvitations)
      .set({ token: newToken, expiresAt, updatedAt: new Date() })
      .where(eq(workspaceInvitations.id, invitation.id))

    const inviteUrl = `${env.APP_URL}/workspace-invite/${newToken}`

    sendEmail({
      to: invitation.email,
      subject: `Reminder: You're invited to join ${workspace.name} on Thirdnod`,
      html: `
        <div style="font-family: 'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
          <h2 style="margin: 0 0 16px;">Invitation Reminder</h2>
          <p style="color: #555; line-height: 1.6;">
            <strong>${escapeHtml(session.user.name || '')}</strong> has invited you to join
            <strong>${escapeHtml(workspace.name)}</strong> on Thirdnod as a <strong>${escapeHtml(invitation.role?.replace('_', ' ') ?? 'member')}</strong>.
          </p>
          <a href="${inviteUrl}"
             style="display: inline-block; margin-top: 16px; padding: 12px 24px; background: ${BRAND_COLOR}; color: #fff; text-decoration: none; border-radius: 9999px; font-weight: 500;">
            Accept Invitation
          </a>
          <p style="margin-top: 24px; color: #999; font-size: 13px;">
            This invitation expires in 7 days.
          </p>
        </div>
      `,
    }).catch(console.error)

    return { resent: true }
  })

// ── Public invite handlers ──────────────────────────────────────────────────

export const getWorkspaceInviteByToken = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const [row] = await db
      .select({
        id: workspaceInvitations.id,
        email: workspaceInvitations.email,
        role: workspaceInvitations.role,
        status: workspaceInvitations.status,
        expiresAt: workspaceInvitations.expiresAt,
        workspaceName: workspaces.name,
        workspaceSlug: workspaces.slug,
        workspaceLogo: workspaces.logoUrl,
        inviterName: users.displayName,
      })
      .from(workspaceInvitations)
      .innerJoin(workspaces, eq(workspaces.id, workspaceInvitations.workspaceId))
      .innerJoin(users, eq(users.id, workspaceInvitations.invitedByUserId))
      .where(eq(workspaceInvitations.token, data.token))
      .limit(1)

    if (!row) return null

    const isExpired = row.expiresAt && new Date(row.expiresAt) < new Date()
    if (isExpired && row.status === 'pending') {
      await db
        .update(workspaceInvitations)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(eq(workspaceInvitations.id, row.id))
      return { ...row, status: 'expired' as const }
    }

    return row
  })

export const acceptInvitation = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    const [invitation] = await db
      .select({
        id: workspaceInvitations.id,
        workspaceId: workspaceInvitations.workspaceId,
        email: workspaceInvitations.email,
        role: workspaceInvitations.role,
        status: workspaceInvitations.status,
        expiresAt: workspaceInvitations.expiresAt,
        departmentId: workspaceInvitations.departmentId,
        teamIds: workspaceInvitations.teamIds,
        workspaceSlug: workspaces.slug,
      })
      .from(workspaceInvitations)
      .innerJoin(workspaces, eq(workspaces.id, workspaceInvitations.workspaceId))
      .where(eq(workspaceInvitations.token, data.token))
      .limit(1)

    if (!invitation) throw new Error('Invitation not found')
    if (invitation.status !== 'pending') {
      throw new Error(`Invitation has already been ${invitation.status}`)
    }

    if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) {
      await db
        .update(workspaceInvitations)
        .set({ status: 'expired', updatedAt: new Date() })
        .where(eq(workspaceInvitations.id, invitation.id))
      throw new Error('This invitation has expired')
    }

    if (session.user.email !== invitation.email) {
      throw new Error('This invitation was sent to a different email address')
    }

    const [existing] = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, invitation.workspaceId),
          eq(workspaceMembers.userId, session.user.id),
        ),
      )
      .limit(1)

    if (existing) {
      await db
        .update(workspaceInvitations)
        .set({ status: 'accepted', updatedAt: new Date() })
        .where(eq(workspaceInvitations.id, invitation.id))
      return { workspaceSlug: invitation.workspaceSlug }
    }

    const [newMember] = await db.insert(workspaceMembers).values({
      workspaceId: invitation.workspaceId,
      userId: session.user.id,
      role: invitation.role ?? 'member',
      departmentId: invitation.departmentId ?? undefined,
    }).returning({ id: workspaceMembers.id })

    if (newMember && invitation.teamIds?.length) {
      await db.insert(orgTeamMembers).values(
        invitation.teamIds.map((teamId) => ({
          teamId,
          memberId: newMember.id,
          role: 'member' as const,
        })),
      )
    }

    await db
      .update(workspaceInvitations)
      .set({ status: 'accepted', updatedAt: new Date() })
      .where(eq(workspaceInvitations.id, invitation.id))

    return { workspaceSlug: invitation.workspaceSlug }
  })

export const declineInvitation = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    const [invitation] = await db
      .select({ id: workspaceInvitations.id, email: workspaceInvitations.email })
      .from(workspaceInvitations)
      .where(
        and(
          eq(workspaceInvitations.token, data.token),
          eq(workspaceInvitations.status, 'pending'),
        ),
      )
      .limit(1)

    if (!invitation) throw new Error('Invitation not found or already responded')

    if (session.user.email !== invitation.email) {
      throw new Error('This invitation was sent to a different email address')
    }

    await db
      .update(workspaceInvitations)
      .set({ status: 'declined', updatedAt: new Date() })
      .where(eq(workspaceInvitations.id, invitation.id))

    return { declined: true }
  })

// ── Self-service join ──────────────────────────────────────────────────────

const generateJoinLinkSchema = z.object({
  slug: z.string(),
  defaultRole: z.enum(['manager', 'member']).optional(),
})

export const generateJoinLink = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => generateJoinLinkSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'invites.manage')
    const token = randomBytes(16).toString('base64url')

    await db
      .update(workspaces)
      .set({
        joinLinkToken: token,
        joinLinkEnabled: true,
        defaultJoinRole: data.defaultRole ?? 'member',
        updatedAt: new Date(),
      })
      .where(eq(workspaces.id, workspace.id))

    return { token }
  })

const toggleJoinLinkSchema = z.object({
  slug: z.string(),
  enabled: z.boolean(),
})

export const toggleJoinLink = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => toggleJoinLinkSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'invites.manage')

    const updates: Record<string, unknown> = {
      joinLinkEnabled: data.enabled,
      updatedAt: new Date(),
    }

    if (data.enabled && !workspace.joinLinkToken) {
      updates.joinLinkToken = randomBytes(16).toString('base64url')
    }

    await db
      .update(workspaces)
      .set(updates)
      .where(eq(workspaces.id, workspace.id))

    return { enabled: data.enabled }
  })

const updateAllowedDomainsSchema = z.object({
  slug: z.string(),
  domains: z.array(z.string().max(255)).max(20),
})

export const updateAllowedDomains = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateAllowedDomainsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requirePermission(data.slug, 'invites.manage')

    const normalized = data.domains
      .map((d) => d.replace(/^@/, '').toLowerCase().trim())
      .filter(Boolean)

    await db
      .update(workspaces)
      .set({ allowedEmailDomains: normalized, updatedAt: new Date() })
      .where(eq(workspaces.id, workspace.id))

    return { domains: normalized }
  })

export const getJoinLinkInfo = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const [row] = await db
      .select({
        name: workspaces.name,
        slug: workspaces.slug,
        logoUrl: workspaces.logoUrl,
        defaultJoinRole: workspaces.defaultJoinRole,
      })
      .from(workspaces)
      .where(
        and(
          eq(workspaces.joinLinkToken, data.token),
          eq(workspaces.joinLinkEnabled, true),
        ),
      )
      .limit(1)

    return row ?? null
  })

export const joinViaLink = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    const [workspace] = await db
      .select({
        id: workspaces.id,
        slug: workspaces.slug,
        maxSeats: workspaces.maxSeats,
        defaultJoinRole: workspaces.defaultJoinRole,
        allowedEmailDomains: workspaces.allowedEmailDomains,
      })
      .from(workspaces)
      .where(
        and(
          eq(workspaces.joinLinkToken, data.token),
          eq(workspaces.joinLinkEnabled, true),
        ),
      )
      .limit(1)

    if (!workspace) throw new Error('This join link is invalid or has been disabled')

    const [existing] = await db
      .select({ id: workspaceMembers.id })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.userId, session.user.id),
        ),
      )
      .limit(1)

    if (existing) return { slug: workspace.slug }

    if (workspace.maxSeats) {
      const [{ value: memberCount }] = await db
        .select({ value: count() })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.workspaceId, workspace.id))

      if (memberCount >= workspace.maxSeats) {
        throw new Error('This workspace has reached its seat limit')
      }
    }

    const domains = workspace.allowedEmailDomains
    if (domains && domains.length > 0) {
      const userDomain = session.user.email.split('@')[1]?.toLowerCase()
      if (!userDomain || !domains.includes(userDomain)) {
        throw new Error(
          `Your email domain (@${userDomain ?? '?'}) is not approved for this workspace. Contact an admin.`,
        )
      }
    }

    await db.insert(workspaceMembers).values({
      workspaceId: workspace.id,
      userId: session.user.id,
      role: workspace.defaultJoinRole ?? 'member',
    })

    return { slug: workspace.slug }
  })
