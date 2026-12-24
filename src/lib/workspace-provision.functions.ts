import { randomBytes, scrypt as scryptCb } from 'node:crypto'
import { promisify } from 'node:util'
import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, count, like } from 'drizzle-orm'
import { assignableRoleSchema } from '@/lib/schemas'
import { env } from './env'
import { db } from './db'
import {
  users,
  accounts,
  verifications,
  workspaces,
  workspaceMembers,
  workspaceInvitations,
} from './db/schema'
import { sendEmail } from './email'
import { buildEmailHtml, escapeHtml } from './email-templates'
import { requirePermission } from './workspace-auth'
import { resolveDepartmentIds } from './departments.functions'

const scrypt = promisify(scryptCb) as (
  password: string,
  salt: string,
  keylen: number,
  options: import('node:crypto').ScryptOptions,
) => Promise<Buffer>

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex')
  const key = await scrypt(password.normalize('NFKC'), salt, 64, {
    N: 16384,
    r: 16,
    p: 1,
    maxmem: 128 * 16384 * 16 * 2,
  })
  return `${salt}:${key.toString('hex')}`
}

// ── Provision Member ────────────────────────────────────────────────────────

const provisionMemberSchema = z.object({
  slug: z.string().min(1),
  email: z.email(),
  name: z.string().min(1).max(255),
  role: assignableRoleSchema.default('member'),
  department: z.string().max(255).optional(),
  jobTitle: z.string().max(255).optional(),
})

export const provisionMember = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => provisionMemberSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requirePermission(data.slug, 'members.manage')
    const email = data.email.toLowerCase()

    // Transition: resolve the free-text department to a departmentId (find-or-create)
    // so both are written. The legacy string is kept until the admin repo migrates.
    let departmentId: string | null = null
    if (data.department) {
      const deptIds = await resolveDepartmentIds(workspace.id, [data.department])
      departmentId = deptIds.get(data.department.trim().toLowerCase()) ?? null
    }

    if (workspace.maxSeats) {
      const [{ total }] = await db
        .select({ total: count() })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.workspaceId, workspace.id))
      if (total >= workspace.maxSeats) {
        throw new Error('Workspace has reached its seat limit')
      }
    }

    const [existingUser] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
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
        throw new Error('This user is already a member of this workspace')
      }

      await db.insert(workspaceMembers).values({
        workspaceId: workspace.id,
        userId: existingUser.id,
        role: data.role,
        department: data.department ?? null,
        departmentId,
        jobTitle: data.jobTitle ?? null,
        status: 'active',
      })

      sendEmail({
        to: email,
        subject: `You've been added to ${workspace.name}`,
        html: buildEmailHtml({
          headerTitle: `Welcome to ${workspace.name}!`,
          bodyHtml: `<p>${escapeHtml(session.user.name)} has added you to the <strong>${escapeHtml(workspace.name)}</strong> workspace on Thirdnod.</p>`,
          ctaUrl: `${env.APP_URL}/workspace/${workspace.slug}/dashboard`,
          ctaLabel: 'Go to Workspace',
        }),
      }).catch(console.error)

      return { status: 'added' as const }
    }

    // Cancel pending invitations for this email in this workspace
    await db
      .update(workspaceInvitations)
      .set({ status: 'declined' })
      .where(
        and(
          eq(workspaceInvitations.workspaceId, workspace.id),
          eq(workspaceInvitations.email, email),
          eq(workspaceInvitations.status, 'pending'),
        ),
      )

    const [newUser] = await db
      .insert(users)
      .values({
        email,
        name: data.name,
        displayName: data.name,
        emailVerified: false,
        status: 'active',
      })
      .returning({ id: users.id })

    await db.insert(workspaceMembers).values({
      workspaceId: workspace.id,
      userId: newUser.id,
      role: data.role,
      department: data.department ?? null,
      departmentId,
      jobTitle: data.jobTitle ?? null,
      status: 'pending_claim',
    })

    await db
      .delete(verifications)
      .where(eq(verifications.identifier, `claim-account:${email}`))

    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)

    await db.insert(verifications).values({
      identifier: `claim-account:${email}`,
      value: token,
      expiresAt,
    })

    sendEmail({
      to: email,
      subject: 'Activate your Thirdnod account',
      html: buildEmailHtml({
        headerTitle: 'Activate your account',
        headerSubtitle: `Welcome to ${workspace.name}!`,
        bodyHtml: `<p>${escapeHtml(session.user.name)} has created a Thirdnod account for you and added you to the <strong>${escapeHtml(workspace.name)}</strong> workspace.</p><p>Click the button below to set your password and get started.</p>`,
        ctaUrl: `${env.APP_URL}/claim-account?token=${token}`,
        ctaLabel: 'Set up your account',
        footer: 'This link expires in 30 days.',
      }),
    }).catch(console.error)

    return { status: 'provisioned' as const }
  })

// ── Validate Claim Token ────────────────────────────────────────────────────

const tokenInput = z.object({ token: z.string().min(1) })

export const validateClaimToken = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => tokenInput.parse(data))
  .handler(async ({ data }) => {
    const [verification] = await db
      .select()
      .from(verifications)
      .where(
        and(
          eq(verifications.value, data.token),
          like(verifications.identifier, 'claim-account:%'),
        ),
      )
      .limit(1)

    if (!verification) return null
    if (new Date() > verification.expiresAt) return null

    const email = verification.identifier.slice('claim-account:'.length)

    const [user] = await db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)

    if (!user) return null

    const [credentialAccount] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(
          eq(accounts.userId, user.id),
          eq(accounts.providerId, 'credential'),
        ),
      )
      .limit(1)

    if (credentialAccount) return null

    const [membership] = await db
      .select({
        workspaceName: workspaces.name,
        workspaceSlug: workspaces.slug,
        workspaceLogo: workspaces.logoUrl,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(
        and(
          eq(workspaceMembers.userId, user.id),
          eq(workspaceMembers.status, 'pending_claim'),
        ),
      )
      .limit(1)

    return {
      userName: user.name,
      userEmail: user.email,
      workspaceName: membership?.workspaceName ?? null,
      workspaceSlug: membership?.workspaceSlug ?? null,
      workspaceLogo: membership?.workspaceLogo ?? null,
    }
  })

// ── Claim Account ───────────────────────────────────────────────────────────

const claimAccountSchema = z.object({
  token: z.string().min(1),
  password: z.string().min(8),
})

export const claimAccount = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => claimAccountSchema.parse(data))
  .handler(async ({ data }) => {
    if (
      !/[A-Z]/.test(data.password) ||
      !/[a-z]/.test(data.password) ||
      !/\d/.test(data.password)
    ) {
      throw new Error(
        'Password must include uppercase, lowercase, and a number',
      )
    }

    const [verification] = await db
      .select()
      .from(verifications)
      .where(
        and(
          eq(verifications.value, data.token),
          like(verifications.identifier, 'claim-account:%'),
        ),
      )
      .limit(1)

    if (!verification) {
      throw new Error('Invalid or expired claim link')
    }
    if (new Date() > verification.expiresAt) {
      throw new Error(
        'This claim link has expired. Ask your workspace admin to resend it.',
      )
    }

    const email = verification.identifier.slice('claim-account:'.length)

    const [user] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, email))
      .limit(1)

    if (!user) {
      throw new Error('Invalid claim link')
    }

    const [existingAccount] = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(
          eq(accounts.userId, user.id),
          eq(accounts.providerId, 'credential'),
        ),
      )
      .limit(1)

    if (existingAccount) {
      throw new Error(
        'This account has already been set up. Try signing in instead.',
      )
    }

    const hashedPassword = await hashPassword(data.password)

    await db.insert(accounts).values({
      userId: user.id,
      accountId: user.id,
      providerId: 'credential',
      password: hashedPassword,
    })

    await db
      .update(users)
      .set({ emailVerified: true })
      .where(eq(users.id, user.id))

    await db
      .update(workspaceMembers)
      .set({ status: 'active' })
      .where(
        and(
          eq(workspaceMembers.userId, user.id),
          eq(workspaceMembers.status, 'pending_claim'),
        ),
      )

    await db
      .delete(verifications)
      .where(eq(verifications.id, verification.id))

    const [membership] = await db
      .select({ slug: workspaces.slug })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(eq(workspaceMembers.userId, user.id))
      .limit(1)

    return { email, workspaceSlug: membership?.slug ?? null }
  })

// ── Resend Claim Email ──────────────────────────────────────────────────────

const resendClaimSchema = z.object({
  slug: z.string().min(1),
  memberId: z.uuid(),
})

export const resendClaimEmail = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => resendClaimSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requirePermission(data.slug, 'members.manage')

    const [member] = await db
      .select({
        userId: workspaceMembers.userId,
        status: workspaceMembers.status,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .limit(1)

    if (!member) throw new Error('Member not found')
    if (member.status !== 'pending_claim') {
      throw new Error('This member has already set up their account')
    }

    const [user] = await db
      .select({ email: users.email })
      .from(users)
      .where(eq(users.id, member.userId))
      .limit(1)

    if (!user) throw new Error('User not found')

    await db
      .delete(verifications)
      .where(eq(verifications.identifier, `claim-account:${user.email}`))

    const token = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)

    await db.insert(verifications).values({
      identifier: `claim-account:${user.email}`,
      value: token,
      expiresAt,
    })

    sendEmail({
      to: user.email,
      subject: 'Activate your Thirdnod account',
      html: buildEmailHtml({
        headerTitle: 'Activate your account',
        headerSubtitle: `Welcome to ${workspace.name}!`,
        bodyHtml: `<p>${escapeHtml(session.user.name)} has created a Thirdnod account for you and added you to the <strong>${escapeHtml(workspace.name)}</strong> workspace.</p><p>Click the button below to set your password and get started.</p>`,
        ctaUrl: `${env.APP_URL}/claim-account?token=${token}`,
        ctaLabel: 'Set up your account',
        footer: 'This link expires in 30 days.',
      }),
    }).catch(console.error)

    return { sent: true }
  })
