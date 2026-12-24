import { randomBytes } from 'node:crypto'
import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, inArray, count, sql } from 'drizzle-orm'
import { assignableRoleSchema } from '@/lib/schemas'
import { BRAND_COLOR } from './constants'
import { db } from './db'
import { env } from './env'
import {
  workspaceMembers,
  workspaceInvitations,
  users,
  verifications,
} from './db/schema'
import { requirePermission } from './workspace-auth'
import { sendEmail } from './email'
import { buildEmailHtml, escapeHtml } from './email-templates'
import { resolveDepartmentIds } from './departments.functions'

const importRowSchema = z.object({
  email: z.email(),
  name: z.string().max(255).optional(),
  role: assignableRoleSchema.optional(),
  department: z.string().max(255).optional(),
  jobTitle: z.string().max(255).optional(),
  managerEmail: z.email().optional(),
  dateOfBirth: z.string().optional(),
  employmentStartDate: z.string().optional(),
})

const bulkImportSchema = z.object({
  slug: z.string(),
  mode: z.enum(['invite', 'provision']).default('invite'),
  rows: z.array(importRowSchema).min(1).max(500),
})

type ImportResult = {
  email: string
  status: 'added' | 'updated' | 'invited' | 'provisioned' | 'skipped' | 'error'
  message?: string
}

export const bulkImportMembers = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => bulkImportSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requirePermission(data.slug, 'import.members')
    const workspaceId = workspace.id

    const deduped = new Map<string, (typeof data.rows)[number]>()
    for (const row of data.rows) {
      deduped.set(row.email.toLowerCase(), row)
    }
    const rows = Array.from(deduped.values())

    const emails = rows.map((r) => r.email.toLowerCase())

    const [existingUsers, existingMembers, [seatCount]] = await Promise.all([
      db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(inArray(users.email, emails)),
      db
        .select({
          id: workspaceMembers.id,
          userId: workspaceMembers.userId,
          role: workspaceMembers.role,
        })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.workspaceId, workspaceId)),
      db
        .select({ value: count() })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.workspaceId, workspaceId)),
    ])

    // Transition: resolve all department names to ids (find-or-create) so writes
    // populate departmentId alongside the legacy free-text `department` string.
    const deptIdByName = await resolveDepartmentIds(
      workspaceId,
      rows.map((r) => r.department).filter((d): d is string => !!d),
    )
    const deptIdFor = (name?: string | null): string | null =>
      name ? (deptIdByName.get(name.trim().toLowerCase()) ?? null) : null

    const userByEmail = new Map(existingUsers.map((u) => [u.email.toLowerCase(), u]))
    const memberByUserId = new Map(existingMembers.map((m) => [m.userId, m]))
    let currentSeatCount = seatCount?.value ?? 0
    const maxSeats = workspace.maxSeats ?? 999999

    const results: ImportResult[] = []
    const newMemberEmailToId = new Map<string, string>()

    // Classify rows into buckets
    type UpdateRow = { email: string; memberId: string; currentRole: string | null; row: (typeof rows)[number] }
    type AddRow = { email: string; userId: string; row: (typeof rows)[number] }
    type InviteRow = { email: string; row: (typeof rows)[number] }

    const toUpdate: UpdateRow[] = []
    const toAdd: AddRow[] = []
    const toInvite: InviteRow[] = []

    for (const row of rows) {
      const email = row.email.toLowerCase()
      const existingUser = userByEmail.get(email)

      if (existingUser && memberByUserId.has(existingUser.id)) {
        const member = memberByUserId.get(existingUser.id)!
        toUpdate.push({ email, memberId: member.id, currentRole: member.role, row })
      } else if (existingUser) {
        if (currentSeatCount >= maxSeats) {
          results.push({ email, status: 'error', message: 'Seat limit reached' })
        } else {
          toAdd.push({ email, userId: existingUser.id, row })
          currentSeatCount++
        }
      } else {
        if (currentSeatCount >= maxSeats) {
          results.push({ email, status: 'error', message: 'Seat limit reached' })
        } else {
          toInvite.push({ email, row })
          currentSeatCount++
        }
      }
    }

    // Batch update existing members (each has different fields, parallelized)
    if (toUpdate.length > 0) {
      const now = new Date()
      await Promise.all(
        toUpdate.map(({ memberId, row, currentRole }) => {
          const updates: Record<string, unknown> = { updatedAt: now }
          if (row.department) {
            updates.department = row.department
            updates.departmentId = deptIdFor(row.department)
          }
          if (row.jobTitle) updates.jobTitle = row.jobTitle
          if (row.role && currentRole !== 'workspace_admin') updates.role = row.role
          if (row.dateOfBirth) updates.dateOfBirth = row.dateOfBirth
          if (row.employmentStartDate) updates.employmentStartDate = row.employmentStartDate
          return db.update(workspaceMembers).set(updates).where(eq(workspaceMembers.id, memberId))
        }),
      )
      for (const { email, memberId } of toUpdate) {
        newMemberEmailToId.set(email, memberId)
        results.push({ email, status: 'updated' })
      }
    }

    // Batch insert new members
    if (toAdd.length > 0) {
      const inserted = await db
        .insert(workspaceMembers)
        .values(
          toAdd.map(({ userId, row }) => ({
            workspaceId,
            userId,
            role: row.role ?? ('member' as const),
            department: row.department ?? null,
            departmentId: deptIdFor(row.department),
            jobTitle: row.jobTitle ?? null,
            dateOfBirth: row.dateOfBirth ?? null,
            employmentStartDate: row.employmentStartDate ?? null,
          })),
        )
        .returning({ id: workspaceMembers.id })

      for (let i = 0; i < toAdd.length; i++) {
        const { email, userId } = toAdd[i]!
        const memberId = inserted[i]!.id
        memberByUserId.set(userId, { id: memberId, userId, role: toAdd[i]!.row.role ?? 'member' })
        newMemberEmailToId.set(email, memberId)
        results.push({ email, status: 'added' })

        sendEmail({
          to: email,
          subject: `You've been added to ${workspace.name} on Thirdnod`,
          html: `
            <div style="font-family: 'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
              <h2 style="margin: 0 0 16px;">Welcome to ${escapeHtml(workspace.name)}!</h2>
              <p style="color: #555; line-height: 1.6;">
                You've been added to <strong>${escapeHtml(workspace.name)}</strong> on Thirdnod.
              </p>
              <a href="${env.APP_URL}/workspace/${data.slug}"
                 style="display: inline-block; margin-top: 16px; padding: 12px 24px; background: ${BRAND_COLOR}; color: #fff; text-decoration: none; border-radius: 9999px; font-weight: 500;">
                Open Workspace
              </a>
            </div>
          `,
        }).catch(console.error)
      }
    }

    // Process non-existing users: invite or provision based on mode
    if (toInvite.length > 0) {
      if (data.mode === 'provision') {
        const provisionEmails = toInvite.map((r) => r.email)

        await db
          .update(workspaceInvitations)
          .set({ status: 'declined' })
          .where(
            and(
              eq(workspaceInvitations.workspaceId, workspaceId),
              inArray(workspaceInvitations.email, provisionEmails),
              eq(workspaceInvitations.status, 'pending'),
            ),
          )

        const insertedUsers = await db
          .insert(users)
          .values(
            toInvite.map(({ email, row }) => ({
              email,
              name: row.name || email.split('@')[0],
              displayName: row.name || email.split('@')[0],
              emailVerified: false,
              status: 'active' as const,
            })),
          )
          .returning({ id: users.id, email: users.email })

        const insertedMembers = await db
          .insert(workspaceMembers)
          .values(
            insertedUsers.map((u, i) => ({
              workspaceId,
              userId: u.id,
              role: toInvite[i]!.row.role ?? ('member' as const),
              department: toInvite[i]!.row.department ?? null,
              departmentId: deptIdFor(toInvite[i]!.row.department),
              jobTitle: toInvite[i]!.row.jobTitle ?? null,
              dateOfBirth: toInvite[i]!.row.dateOfBirth ?? null,
              employmentStartDate: toInvite[i]!.row.employmentStartDate ?? null,
              status: 'pending_claim',
            })),
          )
          .returning({ id: workspaceMembers.id })

        const identifiers = insertedUsers.map((u) => `claim-account:${u.email}`)
        await db
          .delete(verifications)
          .where(inArray(verifications.identifier, identifiers))

        const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        const tokenRecords = insertedUsers.map((u) => ({
          identifier: `claim-account:${u.email}`,
          value: randomBytes(32).toString('base64url'),
          expiresAt,
        }))
        await db.insert(verifications).values(tokenRecords)

        for (let i = 0; i < insertedUsers.length; i++) {
          const u = insertedUsers[i]!
          const memberId = insertedMembers[i]!.id
          const token = tokenRecords[i]!.value

          memberByUserId.set(u.id, { id: memberId, userId: u.id, role: toInvite[i]!.row.role ?? 'member' })
          newMemberEmailToId.set(u.email, memberId)
          userByEmail.set(u.email, { id: u.id, email: u.email })

          results.push({ email: u.email, status: 'provisioned' })

          sendEmail({
            to: u.email,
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
        }
      } else {
        const inviteEmails = toInvite.map((r) => r.email)
        const pendingInvites = await db
          .select({ email: workspaceInvitations.email })
          .from(workspaceInvitations)
          .where(
            and(
              eq(workspaceInvitations.workspaceId, workspaceId),
              inArray(workspaceInvitations.email, inviteEmails),
              eq(workspaceInvitations.status, 'pending'),
            ),
          )
        const pendingSet = new Set(pendingInvites.map((r) => r.email.toLowerCase()))

        const toActuallyInvite: typeof toInvite = []
        for (const entry of toInvite) {
          if (pendingSet.has(entry.email)) {
            results.push({ email: entry.email, status: 'skipped', message: 'Pending invite exists' })
          } else {
            toActuallyInvite.push(entry)
          }
        }

        if (toActuallyInvite.length > 0) {
          const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
          const inviteValues = toActuallyInvite.map(({ email, row }) => {
            const token = randomBytes(16).toString('base64url').slice(0, 22).toLowerCase()
            return { email, token, row, expiresAt }
          })

          await db.insert(workspaceInvitations).values(
            inviteValues.map(({ email, token, row, expiresAt: exp }) => ({
              workspaceId,
              invitedByUserId: session.user.id,
              email,
              role: row.role ?? ('member' as const),
              token,
              expiresAt: exp,
            })),
          )

          for (const { email, token, row } of inviteValues) {
            results.push({ email, status: 'invited' })
            const inviteUrl = `${env.APP_URL}/workspace-invite/${token}`

            sendEmail({
              to: email,
              subject: `You're invited to join ${workspace.name} on Thirdnod`,
              html: `
                <div style="font-family: 'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; max-width: 480px; margin: 0 auto; padding: 24px;">
                  <h2 style="margin: 0 0 16px;">You've been invited!</h2>
                  <p style="color: #555; line-height: 1.6;">
                    You've been invited to join <strong>${escapeHtml(workspace.name)}</strong> on Thirdnod.
                    ${row.name ? `We've set up your profile as <strong>${escapeHtml(row.name)}</strong>.` : ''}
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
          }
        }
      }
    }

    // Second pass: batch resolve managerEmail references
    const managerUpdates: { memberId: string; managerMemberId: string }[] = []
    for (const row of rows) {
      if (!row.managerEmail) continue
      const email = row.email.toLowerCase()
      const managerEmail = row.managerEmail.toLowerCase()

      const result = results.find((r) => r.email === email)
      if (!result || result.status === 'error') continue

      const memberId = newMemberEmailToId.get(email)
      if (!memberId) continue

      const managerUser = userByEmail.get(managerEmail)
      if (!managerUser) {
        result.message = (result.message ? result.message + '; ' : '') + `Manager ${row.managerEmail} not found`
        continue
      }

      const managerMember = memberByUserId.get(managerUser.id)
      if (!managerMember) {
        result.message = (result.message ? result.message + '; ' : '') + `Manager ${row.managerEmail} is not a workspace member`
        continue
      }

      if (managerMember.id === memberId) continue
      managerUpdates.push({ memberId, managerMemberId: managerMember.id })
    }

    if (managerUpdates.length > 0) {
      const now = new Date()
      const ids = managerUpdates.map((u) => u.memberId)
      const managerIds = managerUpdates.map((u) => u.managerMemberId)
      await db.execute(
        sql`UPDATE workspace_members
            SET manager_member_id = c.manager_id, updated_at = ${now}
            FROM unnest(${ids}::uuid[], ${managerIds}::uuid[]) AS c(id, manager_id)
            WHERE workspace_members.id = c.id`,
      )
    }

    const summary = {
      added: results.filter((r) => r.status === 'added').length,
      updated: results.filter((r) => r.status === 'updated').length,
      invited: results.filter((r) => r.status === 'invited').length,
      provisioned: results.filter((r) => r.status === 'provisioned').length,
      skipped: results.filter((r) => r.status === 'skipped').length,
      errors: results.filter((r) => r.status === 'error').length,
    }

    return { results, summary }
  })
