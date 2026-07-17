import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, desc, sql, gte, lte, inArray, asc } from 'drizzle-orm'
import { db } from './db'
import {
  workspaces,
  workspaceMembers,
  customMilestoneTypes,
  workspaceMilestoneConfigs,
  milestoneEvents,
  milestoneMessages,
  milestoneMessageReactions,
  nods,
  nodRecipients,
  users,
  pointsTransactions,
  departments,
} from './db/schema'
import {
  requireWorkspaceMember,
  requireWorkspaceAdmin,
  requireWorkspaceManager,
} from './workspace-auth'
import { generateSlug } from './slug'
import { createNotification } from './notification.functions'

// ── Zod schemas ──────────────────────────────────────────────────────────

const slugSchema = z.object({ slug: z.string() })

const milestoneConfigSchema = z.object({
  milestoneType: z.enum(['birthday', 'work_anniversary']).nullable().optional(),
  customMilestoneTypeId: z.uuid().nullable().optional(),
  enabled: z.boolean().optional(),
  celebrationMode: z.enum(['auto_post', 'notify_manager', 'notify_team']).optional(),
  advanceNoticeDays: z.number().int().min(0).max(30).optional(),
  pileOnEnabled: z.boolean().optional(),
  pileOnDeadlineDays: z.number().int().min(1).max(14).optional(),
  autoPostTemplate: z.string().max(5000).nullable().optional(),
  pointsToAward: z.number().int().min(0).optional(),
  pointsTiers: z.any().nullable().optional(),
})

const updateSettingsSchema = z.object({
  slug: z.string(),
  autoCelebrateBirthdays: z.boolean().optional(),
  autoCelebrateAnniversaries: z.boolean().optional(),
  celebrationMode: z.enum(['auto_post', 'notify_manager', 'notify_team', 'notify']).optional(),
  configs: z.array(milestoneConfigSchema).optional(),
})

const createCustomTypeSchema = z.object({
  slug: z.string(),
  name: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  icon: z.string().max(10).nullable().optional(),
  color: z.string().max(7).nullable().optional(),
  triggerType: z.enum(['days_after_employment_start', 'annual_employment_date', 'manual']),
  triggerDays: z.number().int().min(1).nullable().optional(),
})

const updateCustomTypeSchema = createCustomTypeSchema.partial().extend({
  slug: z.string(),
  id: z.uuid(),
})

const deleteCustomTypeSchema = z.object({
  slug: z.string(),
  id: z.uuid(),
})

const eventsListSchema = z.object({
  slug: z.string(),
  status: z.enum(['pending', 'auto_posted', 'notified', 'completed', 'skipped']).optional(),
  type: z.enum(['birthday', 'work_anniversary']).optional(),
  fromDate: z.string().optional(),
  toDate: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
})

const eventIdSchema = z.object({
  slug: z.string(),
  eventId: z.uuid(),
})

const updateMemberDataSchema = z.object({
  slug: z.string(),
  memberId: z.uuid(),
  dateOfBirth: z.string().nullable().optional(),
  employmentStartDate: z.string().nullable().optional(),
})

const toggleOptOutSchema = z.object({
  slug: z.string(),
  optOut: z.boolean(),
})

const upcomingSchema = z.object({
  slug: z.string(),
  days: z.number().int().min(1).max(90).optional(),
})

const bulkImportSchema = z.object({
  slug: z.string(),
  rows: z.array(
    z.object({
      email: z.string().email(),
      dateOfBirth: z.string().nullable().optional(),
      employmentStartDate: z.string().nullable().optional(),
    }),
  ),
})

const addMessageSchema = z.object({
  slug: z.string(),
  milestoneEventId: z.uuid(),
  messageBody: z.string().min(1).max(5000),
  gifUrl: z.string().max(500).nullable().optional(),
})

const updateMessageSchema = z.object({
  slug: z.string(),
  messageId: z.uuid(),
  messageBody: z.string().min(1).max(5000).optional(),
  gifUrl: z.string().max(500).nullable().optional(),
})

const deleteMessageSchema = z.object({
  slug: z.string(),
  messageId: z.uuid(),
})

// ── 3.2 getMilestoneSettings ─────────────────────────────────────────────

export const getMilestoneSettings = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => slugSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceMember(data.slug)

    const rawConfigs = await db
      .select()
      .from(workspaceMilestoneConfigs)
      .where(eq(workspaceMilestoneConfigs.workspaceId, workspace.id))

    const configs = rawConfigs.map((c) => ({
      id: c.id,
      workspaceId: c.workspaceId,
      milestoneType: c.milestoneType,
      customMilestoneTypeId: c.customMilestoneTypeId,
      enabled: c.enabled,
      celebrationMode: c.celebrationMode,
      advanceNoticeDays: c.advanceNoticeDays,
      pileOnEnabled: c.pileOnEnabled,
      pileOnDeadlineDays: c.pileOnDeadlineDays,
      autoPostTemplate: c.autoPostTemplate,
      pointsToAward: c.pointsToAward,
      pointsTiers: c.pointsTiers as Record<string, number> | null,
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }))

    const customTypes = await db
      .select()
      .from(customMilestoneTypes)
      .where(
        and(
          eq(customMilestoneTypes.workspaceId, workspace.id),
          eq(customMilestoneTypes.isActive, true),
        ),
      )
      .orderBy(asc(customMilestoneTypes.name))

    return {
      autoCelebrateBirthdays: workspace.autoCelebrateBirthdays,
      autoCelebrateAnniversaries: workspace.autoCelebrateAnniversaries,
      celebrationMode: workspace.celebrationMode,
      configs,
      customTypes,
    }
  })

// ── 3.3 updateMilestoneSettings ──────────────────────────────────────────

export const updateMilestoneSettings = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateSettingsSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const wsUpdates: Record<string, unknown> = { updatedAt: sql`now()` }
    if (data.autoCelebrateBirthdays !== undefined)
      wsUpdates.autoCelebrateBirthdays = data.autoCelebrateBirthdays
    if (data.autoCelebrateAnniversaries !== undefined)
      wsUpdates.autoCelebrateAnniversaries = data.autoCelebrateAnniversaries
    if (data.celebrationMode !== undefined)
      wsUpdates.celebrationMode = data.celebrationMode

    if (Object.keys(wsUpdates).length > 1) {
      await db
        .update(workspaces)
        .set(wsUpdates)
        .where(eq(workspaces.id, workspace.id))
    }

    if (data.configs?.length) {
      for (const cfg of data.configs) {
        const values = {
          workspaceId: workspace.id,
          milestoneType: cfg.milestoneType ?? null,
          customMilestoneTypeId: cfg.customMilestoneTypeId ?? null,
          enabled: cfg.enabled ?? true,
          celebrationMode: cfg.celebrationMode ?? 'auto_post',
          advanceNoticeDays: cfg.advanceNoticeDays ?? 3,
          pileOnEnabled: cfg.pileOnEnabled ?? true,
          pileOnDeadlineDays: cfg.pileOnDeadlineDays ?? 1,
          autoPostTemplate: cfg.autoPostTemplate ?? null,
          pointsToAward: cfg.pointsToAward ?? 0,
          pointsTiers: cfg.pointsTiers ?? null,
          updatedAt: sql`now()`,
        }

        if (cfg.milestoneType) {
          await db
            .insert(workspaceMilestoneConfigs)
            .values(values)
            .onConflictDoUpdate({
              target: [
                workspaceMilestoneConfigs.workspaceId,
                workspaceMilestoneConfigs.milestoneType,
              ],
              set: {
                enabled: values.enabled,
                celebrationMode: values.celebrationMode,
                advanceNoticeDays: values.advanceNoticeDays,
                pileOnEnabled: values.pileOnEnabled,
                pileOnDeadlineDays: values.pileOnDeadlineDays,
                autoPostTemplate: values.autoPostTemplate,
                pointsToAward: values.pointsToAward,
                pointsTiers: values.pointsTiers,
                updatedAt: sql`now()`,
              },
            })
        } else if (cfg.customMilestoneTypeId) {
          await db
            .insert(workspaceMilestoneConfigs)
            .values(values)
            .onConflictDoUpdate({
              target: [
                workspaceMilestoneConfigs.workspaceId,
                workspaceMilestoneConfigs.customMilestoneTypeId,
              ],
              set: {
                enabled: values.enabled,
                celebrationMode: values.celebrationMode,
                advanceNoticeDays: values.advanceNoticeDays,
                pileOnEnabled: values.pileOnEnabled,
                pileOnDeadlineDays: values.pileOnDeadlineDays,
                autoPostTemplate: values.autoPostTemplate,
                pointsToAward: values.pointsToAward,
                pointsTiers: values.pointsTiers,
                updatedAt: sql`now()`,
              },
            })
        }
      }
    }

    return { success: true }
  })

// ── 3.4 createCustomMilestoneType ────────────────────────────────────────

export const createCustomMilestoneType = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => createCustomTypeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    if (
      data.triggerType !== 'manual' &&
      (data.triggerDays === null || data.triggerDays === undefined)
    ) {
      throw new Error('triggerDays is required for non-manual trigger types')
    }

    const [customType] = await db
      .insert(customMilestoneTypes)
      .values({
        workspaceId: workspace.id,
        name: data.name,
        description: data.description ?? null,
        icon: data.icon ?? null,
        color: data.color ?? null,
        triggerType: data.triggerType,
        triggerDays: data.triggerDays ?? null,
      })
      .returning()

    await db.insert(workspaceMilestoneConfigs).values({
      workspaceId: workspace.id,
      customMilestoneTypeId: customType.id,
    })

    return customType
  })

// ── 3.5 updateCustomMilestoneType ────────────────────────────────────────

export const updateCustomMilestoneType = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateCustomTypeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const updates: Record<string, unknown> = { updatedAt: sql`now()` }
    if (data.name !== undefined) updates.name = data.name
    if (data.description !== undefined) updates.description = data.description
    if (data.icon !== undefined) updates.icon = data.icon
    if (data.color !== undefined) updates.color = data.color
    if (data.triggerType !== undefined) updates.triggerType = data.triggerType
    if (data.triggerDays !== undefined) updates.triggerDays = data.triggerDays

    const [updated] = await db
      .update(customMilestoneTypes)
      .set(updates)
      .where(
        and(
          eq(customMilestoneTypes.id, data.id),
          eq(customMilestoneTypes.workspaceId, workspace.id),
        ),
      )
      .returning()

    if (!updated) throw new Error('Custom milestone type not found')

    return updated
  })

// ── 3.6 deleteCustomMilestoneType ────────────────────────────────────────

export const deleteCustomMilestoneType = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteCustomTypeSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const [updated] = await db
      .update(customMilestoneTypes)
      .set({ isActive: false, updatedAt: sql`now()` })
      .where(
        and(
          eq(customMilestoneTypes.id, data.id),
          eq(customMilestoneTypes.workspaceId, workspace.id),
        ),
      )
      .returning()

    if (!updated) throw new Error('Custom milestone type not found')

    await db
      .update(workspaceMilestoneConfigs)
      .set({ enabled: false, updatedAt: sql`now()` })
      .where(
        and(
          eq(workspaceMilestoneConfigs.workspaceId, workspace.id),
          eq(workspaceMilestoneConfigs.customMilestoneTypeId, data.id),
        ),
      )

    await db
      .update(milestoneEvents)
      .set({ status: 'skipped', updatedAt: sql`now()` })
      .where(
        and(
          eq(milestoneEvents.workspaceId, workspace.id),
          eq(milestoneEvents.customMilestoneTypeId, data.id),
          eq(milestoneEvents.status, 'pending'),
        ),
      )

    return { success: true }
  })

// ── 3.7 getMilestoneEvents ───────────────────────────────────────────────

export const getMilestoneEvents = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => eventsListSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)

    const conditions = [eq(milestoneEvents.workspaceId, workspace.id)]

    if (data.status) conditions.push(eq(milestoneEvents.status, data.status))
    if (data.type) conditions.push(eq(milestoneEvents.type, data.type))
    if (data.fromDate) conditions.push(gte(milestoneEvents.eventDate, data.fromDate))
    if (data.toDate) conditions.push(lte(milestoneEvents.eventDate, data.toDate))

    const limit = data.limit ?? 50
    const offset = data.offset ?? 0

    const events = await db
      .select({
        event: milestoneEvents,
        memberName: users.name,
        memberDisplayName: users.displayName,
        memberEmail: users.email,
      })
      .from(milestoneEvents)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, milestoneEvents.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(and(...conditions))
      .orderBy(desc(milestoneEvents.eventDate))
      .limit(limit)
      .offset(offset)

    return events
  })

// ── 3.8 getMilestoneEvent ────────────────────────────────────────────────

export const getMilestoneEvent = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => eventIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceMember(data.slug)

    const [event] = await db
      .select({
        event: milestoneEvents,
        memberName: users.name,
        memberDisplayName: users.displayName,
        memberEmail: users.email,
        celebrantUserId: users.id,
      })
      .from(milestoneEvents)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, milestoneEvents.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(milestoneEvents.id, data.eventId),
          eq(milestoneEvents.workspaceId, workspace.id),
        ),
      )

    if (!event) throw new Error('Milestone event not found')

    const isCelebrant = event.celebrantUserId === session.user.id
    if (
      isCelebrant &&
      event.event.type === 'birthday' &&
      event.event.status === 'pending'
    ) {
      throw new Error('Milestone event not found')
    }

    const messages = await db
      .select({
        message: milestoneMessages,
        authorName: users.name,
        authorDisplayName: users.displayName,
      })
      .from(milestoneMessages)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, milestoneMessages.authorMemberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(milestoneMessages.milestoneEventId, data.eventId))
      .orderBy(asc(milestoneMessages.displayOrder), asc(milestoneMessages.createdAt))

    let linkedNod = null
    if (event.event.nodId) {
      const [nod] = await db
        .select({
          id: nods.id,
          messageBody: nods.messageBody,
          slug: nods.slug,
          publishedAt: nods.publishedAt,
          postType: nods.postType,
        })
        .from(nods)
        .where(eq(nods.id, event.event.nodId))
      linkedNod = nod ?? null
    }

    return { ...event, messages, linkedNod }
  })

// ── 3.9 skipMilestoneEvent ───────────────────────────────────────────────

export const skipMilestoneEvent = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => eventIdSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)

    const [updated] = await db
      .update(milestoneEvents)
      .set({ status: 'skipped', updatedAt: sql`now()` })
      .where(
        and(
          eq(milestoneEvents.id, data.eventId),
          eq(milestoneEvents.workspaceId, workspace.id),
          inArray(milestoneEvents.status, ['pending', 'notified', 'auto_posted']),
        ),
      )
      .returning()

    if (!updated) throw new Error('Event not found or already processed')

    if (updated.pointsAwarded && updated.pointsAwarded > 0) {
      await db.insert(pointsTransactions).values({
        workspaceId: workspace.id,
        memberId: updated.memberId,
        balanceType: 'redeemable',
        type: 'adjustment',
        points: -updated.pointsAwarded,
        refType: 'milestone_event',
        refId: updated.id,
      })

      await db.execute(
        sql`UPDATE workspace_members
            SET points_redeemable_balance = GREATEST(0, points_redeemable_balance - ${updated.pointsAwarded}),
                points_earned_lifetime = GREATEST(0, points_earned_lifetime - ${updated.pointsAwarded}),
                updated_at = now()
            WHERE id = ${updated.memberId}`,
      )

      await db
        .update(milestoneEvents)
        .set({ pointsAwarded: 0 })
        .where(eq(milestoneEvents.id, updated.id))
    }

    return { success: true }
  })

// ── 3.10 triggerMilestonePost ────────────────────────────────────────────

export const triggerMilestonePost = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    z
      .object({
        slug: z.string(),
        eventId: z.uuid(),
        messageBody: z.string().min(1).max(30000).optional(),
      })
      .parse(data),
  )
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceManager(data.slug)

    const [event] = await db
      .select()
      .from(milestoneEvents)
      .where(
        and(
          eq(milestoneEvents.id, data.eventId),
          eq(milestoneEvents.workspaceId, workspace.id),
        ),
      )

    if (!event) throw new Error('Milestone event not found')
    if (event.status === 'auto_posted' || event.status === 'completed') {
      throw new Error('Event already has a post')
    }

    const [celebrant] = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        userName: users.name,
        userDisplayName: users.displayName,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.id, event.memberId))

    if (!celebrant) throw new Error('Celebrant member not found')

    const label =
      event.type === 'birthday' ? 'Birthday' : 'Work Anniversary'
    const body =
      data.messageBody ??
      `Happy ${label}${celebrant.userDisplayName ? `, ${celebrant.userDisplayName}` : ''}! 🎉`

    const nodSlug = generateSlug(
      `milestone-${label.toLowerCase().replace(/\s+/g, '-')}-${celebrant.userName ?? 'member'}`,
    )

    const [newNod] = await db
      .insert(nods)
      .values({
        senderId: session.user.id,
        workspaceId: workspace.id,
        status: 'published',
        postType: 'milestone',
        messageBody: body,
        slug: nodSlug,
        metadata: {
          milestoneEventId: event.id,
          milestoneType: event.type,
          yearsOfService: event.yearsOfService,
        },
        publishedAt: sql`now()`,
      })
      .returning()

    await db.insert(nodRecipients).values({
      nodId: newNod.id,
      recipientName: celebrant.userDisplayName ?? celebrant.userName ?? 'Team Member',
      email: null,
      claimedByUserId: celebrant.userId,
    })

    await db
      .update(milestoneEvents)
      .set({
        status: 'completed',
        nodId: newNod.id,
        updatedAt: sql`now()`,
      })
      .where(eq(milestoneEvents.id, event.id))

    await createNotification({
      userId: celebrant.userId,
      type: 'milestone_upcoming',
      title: `Happy ${label}!`,
      body: `Your team celebrated your ${label.toLowerCase()}.`,
      data: { milestoneEventId: event.id, nodId: newNod.id },
    })

    return { nodId: newNod.id, slug: newNod.slug }
  })

// ── 3.11 updateMemberMilestoneData ───────────────────────────────────────

export const updateMemberMilestoneData = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateMemberDataSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceManager(data.slug)

    const updates: Record<string, unknown> = { updatedAt: sql`now()` }
    if (data.dateOfBirth !== undefined) updates.dateOfBirth = data.dateOfBirth
    if (data.employmentStartDate !== undefined)
      updates.employmentStartDate = data.employmentStartDate

    const [updated] = await db
      .update(workspaceMembers)
      .set(updates)
      .where(
        and(
          eq(workspaceMembers.id, data.memberId),
          eq(workspaceMembers.workspaceId, workspace.id),
        ),
      )
      .returning({ id: workspaceMembers.id })

    if (!updated) throw new Error('Member not found')

    return { success: true }
  })

// ── 3.12 toggleBirthdayOptOut ────────────────────────────────────────────

export const toggleBirthdayOptOut = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => toggleOptOutSchema.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    await db
      .update(workspaceMembers)
      .set({ birthdayOptOut: data.optOut, updatedAt: sql`now()` })
      .where(eq(workspaceMembers.id, member.id))

    return { success: true }
  })

// ── 3.13 getUpcomingMilestones ───────────────────────────────────────────

export const getUpcomingMilestones = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => upcomingSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceMember(data.slug)

    const days = data.days ?? 14
    const today = new Date().toISOString().slice(0, 10)
    const endDate = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)

    const events = await db
      .select({
        event: milestoneEvents,
        memberName: users.name,
        memberDisplayName: users.displayName,
        celebrantUserId: users.id,
      })
      .from(milestoneEvents)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, milestoneEvents.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(milestoneEvents.workspaceId, workspace.id),
          gte(milestoneEvents.eventDate, today),
          lte(milestoneEvents.eventDate, endDate),
          inArray(milestoneEvents.status, ['pending', 'notified']),
        ),
      )
      .orderBy(asc(milestoneEvents.eventDate))

    return events.filter(
      (e) =>
        !(
          e.celebrantUserId === session.user.id &&
          e.event.type === 'birthday' &&
          e.event.status === 'pending'
        ),
    )
  })

// ── 3.14 bulkImportMilestoneData ─────────────────────────────────────────

export const bulkImportMilestoneData = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => bulkImportSchema.parse(data))
  .handler(async ({ data }) => {
    const { workspace } = await requireWorkspaceAdmin(data.slug)

    const emails = data.rows.map((r) => r.email.toLowerCase())

    const members = await db
      .select({
        memberId: workspaceMembers.id,
        email: users.email,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          inArray(sql`lower(${users.email})`, emails),
        ),
      )

    const memberByEmail = new Map(
      members.map((m) => [m.email.toLowerCase(), m.memberId]),
    )

    const results: Array<{
      email: string
      status: 'updated' | 'not_found' | 'error'
      error?: string
    }> = []

    for (const row of data.rows) {
      const memberId = memberByEmail.get(row.email.toLowerCase())
      if (!memberId) {
        results.push({ email: row.email, status: 'not_found' })
        continue
      }

      try {
        const updates: Record<string, unknown> = { updatedAt: sql`now()` }
        if (row.dateOfBirth !== undefined) updates.dateOfBirth = row.dateOfBirth
        if (row.employmentStartDate !== undefined)
          updates.employmentStartDate = row.employmentStartDate

        await db
          .update(workspaceMembers)
          .set(updates)
          .where(eq(workspaceMembers.id, memberId))

        results.push({ email: row.email, status: 'updated' })
      } catch (e) {
        results.push({
          email: row.email,
          status: 'error',
          error: e instanceof Error ? e.message : 'Unknown error',
        })
      }
    }

    const updated = results.filter((r) => r.status === 'updated').length
    const notFound = results.filter((r) => r.status === 'not_found').length
    const errors = results.filter((r) => r.status === 'error').length

    return { results, summary: { total: data.rows.length, updated, notFound, errors } }
  })

// ── 4.5 addMilestoneMessage ──────────────────────────────────────────────

export const addMilestoneMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => addMessageSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace, member } = await requireWorkspaceMember(data.slug)

    const [event] = await db
      .select()
      .from(milestoneEvents)
      .where(
        and(
          eq(milestoneEvents.id, data.milestoneEventId),
          eq(milestoneEvents.workspaceId, workspace.id),
        ),
      )

    if (!event) throw new Error('Milestone event not found')

    const [celebrantMember] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, event.memberId))

    if (celebrantMember?.userId === session.user.id) {
      throw new Error('Cannot add a message to your own milestone')
    }

    if (event.pileOnClosesAt && new Date() > event.pileOnClosesAt) {
      throw new Error('Pile-on window has closed')
    }

    if (!event.pileOnOpensAt || new Date() < event.pileOnOpensAt) {
      throw new Error('Pile-on window is not open yet')
    }

    const [message] = await db
      .insert(milestoneMessages)
      .values({
        milestoneEventId: data.milestoneEventId,
        authorMemberId: member.id,
        messageBody: data.messageBody,
        gifUrl: data.gifUrl ?? null,
      })
      .onConflictDoUpdate({
        target: [milestoneMessages.milestoneEventId, milestoneMessages.authorMemberId],
        set: {
          messageBody: data.messageBody,
          gifUrl: data.gifUrl ?? null,
          updatedAt: sql`now()`,
        },
      })
      .returning()

    return message
  })

// ── 4.6 updateMilestoneMessage ───────────────────────────────────────────

export const updateMilestoneMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateMessageSchema.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [existing] = await db
      .select()
      .from(milestoneMessages)
      .where(eq(milestoneMessages.id, data.messageId))

    if (!existing) throw new Error('Message not found')
    if (existing.authorMemberId !== member.id) {
      throw new Error('Can only edit your own message')
    }

    const [event] = await db
      .select({ pileOnClosesAt: milestoneEvents.pileOnClosesAt })
      .from(milestoneEvents)
      .where(eq(milestoneEvents.id, existing.milestoneEventId))

    if (event?.pileOnClosesAt && new Date() > event.pileOnClosesAt) {
      throw new Error('Pile-on window has closed')
    }

    const updates: Record<string, unknown> = { updatedAt: sql`now()` }
    if (data.messageBody !== undefined) updates.messageBody = data.messageBody
    if (data.gifUrl !== undefined) updates.gifUrl = data.gifUrl

    const [updated] = await db
      .update(milestoneMessages)
      .set(updates)
      .where(eq(milestoneMessages.id, data.messageId))
      .returning()

    return updated
  })

// ── 4.6 deleteMilestoneMessage ───────────────────────────────────────────

export const deleteMilestoneMessage = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteMessageSchema.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const [existing] = await db
      .select()
      .from(milestoneMessages)
      .where(eq(milestoneMessages.id, data.messageId))

    if (!existing) throw new Error('Message not found')
    if (existing.authorMemberId !== member.id) {
      throw new Error('Can only delete your own message')
    }

    const [event] = await db
      .select({ pileOnClosesAt: milestoneEvents.pileOnClosesAt })
      .from(milestoneEvents)
      .where(eq(milestoneEvents.id, existing.milestoneEventId))

    if (event?.pileOnClosesAt && new Date() > event.pileOnClosesAt) {
      throw new Error('Pile-on window has closed')
    }

    await db
      .delete(milestoneMessages)
      .where(eq(milestoneMessages.id, data.messageId))

    return { success: true }
  })

// ── 3.18 getCelebrations ────────────────────────────────────────────────

const celebrationsSchema = z.object({
  slug: z.string(),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2020).max(2100),
})

export const getCelebrations = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => celebrationsSchema.parse(data))
  .handler(async ({ data }) => {
    const { session, workspace } = await requireWorkspaceMember(data.slug)

    const mm = String(data.month).padStart(2, '0')
    const lastDay = new Date(data.year, data.month, 0).getDate()
    const startDate = `${data.year}-${mm}-01`
    const endDate = `${data.year}-${mm}-${String(lastDay).padStart(2, '0')}`

    const cronEvents = await db
      .select({
        event: milestoneEvents,
        memberName: users.name,
        memberDisplayName: users.displayName,
        celebrantUserId: users.id,
        memberId: workspaceMembers.id,
        departmentName: departments.name,
      })
      .from(milestoneEvents)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, milestoneEvents.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .leftJoin(departments, eq(departments.id, workspaceMembers.departmentId))
      .where(
        and(
          eq(milestoneEvents.workspaceId, workspace.id),
          gte(milestoneEvents.eventDate, startDate),
          lte(milestoneEvents.eventDate, endDate),
          inArray(milestoneEvents.status, ['pending', 'notified', 'auto_posted', 'completed']),
        ),
      )
      .orderBy(asc(milestoneEvents.eventDate))

    const cronKey = (memberId: string, type: string) => `${memberId}:${type}`
    const cronSet = new Set(cronEvents.map((e) => cronKey(e.memberId, e.event.type)))

    type CelebrationItem = {
      event: (typeof cronEvents)[number]['event'] | null
      memberName: string | null
      memberDisplayName: string | null
      celebrantUserId: string
      type: 'birthday' | 'work_anniversary'
      eventDate: string
      yearsOfService: number | null
      projected: boolean
      departmentName: string | null
    }

    const results: CelebrationItem[] = cronEvents.map((e) => ({
      event: e.event,
      memberName: e.memberName,
      memberDisplayName: e.memberDisplayName,
      celebrantUserId: e.celebrantUserId,
      type: e.event.type,
      eventDate: e.event.eventDate,
      yearsOfService: e.event.yearsOfService,
      projected: false,
      departmentName: e.departmentName,
    }))

    const projectedMembers = await db
      .select({
        memberId: workspaceMembers.id,
        userId: users.id,
        memberName: users.name,
        memberDisplayName: users.displayName,
        dateOfBirth: workspaceMembers.dateOfBirth,
        employmentStartDate: workspaceMembers.employmentStartDate,
        birthdayOptOut: workspaceMembers.birthdayOptOut,
        departmentName: departments.name,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .leftJoin(departments, eq(departments.id, workspaceMembers.departmentId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspace.id),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    for (const m of projectedMembers) {
      if (workspace.autoCelebrateBirthdays && m.dateOfBirth && !m.birthdayOptOut) {
        const dob = new Date(m.dateOfBirth + 'T00:00:00')
        if (dob.getMonth() + 1 === data.month && !cronSet.has(cronKey(m.memberId, 'birthday'))) {
          const day = String(dob.getDate()).padStart(2, '0')
          results.push({
            event: null,
            memberName: m.memberName,
            memberDisplayName: m.memberDisplayName,
            celebrantUserId: m.userId,
            type: 'birthday',
            eventDate: `${data.year}-${mm}-${day}`,
            yearsOfService: null,
            projected: true,
            departmentName: m.departmentName,
          })
        }
      }

      if (workspace.autoCelebrateAnniversaries && m.employmentStartDate) {
        const esd = new Date(m.employmentStartDate + 'T00:00:00')
        if (esd.getMonth() + 1 === data.month && !cronSet.has(cronKey(m.memberId, 'work_anniversary'))) {
          const day = String(esd.getDate()).padStart(2, '0')
          const years = data.year - esd.getFullYear()
          if (years > 0) {
            results.push({
              event: null,
              memberName: m.memberName,
              memberDisplayName: m.memberDisplayName,
              celebrantUserId: m.userId,
              type: 'work_anniversary',
              eventDate: `${data.year}-${mm}-${day}`,
              yearsOfService: years,
              projected: true,
              departmentName: m.departmentName,
            })
          }
        }
      }
    }

    results.sort((a, b) => a.eventDate.localeCompare(b.eventDate))

    return results.filter(
      (e) =>
        !(
          e.celebrantUserId === session.user.id &&
          e.type === 'birthday' &&
          (e.projected || e.event?.status === 'pending')
        ),
    )
  })

// ── 5.1 togglePileOnReaction ────────────────────────────────────────────

const ALLOWED_EMOJIS = ['❤️', '😊', '🎉', '👏', '🙏', '😍'] as const

const togglePileOnReactionSchema = z.object({
  slug: z.string(),
  messageId: z.uuid(),
  emoji: z.string().max(10),
})

export const togglePileOnReaction = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => togglePileOnReactionSchema.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    if (!ALLOWED_EMOJIS.includes(data.emoji as (typeof ALLOWED_EMOJIS)[number])) {
      throw new Error('Invalid emoji')
    }

    const [existing] = await db
      .select({ id: milestoneMessageReactions.id })
      .from(milestoneMessageReactions)
      .where(
        and(
          eq(milestoneMessageReactions.messageId, data.messageId),
          eq(milestoneMessageReactions.memberId, member.id),
          eq(milestoneMessageReactions.emoji, data.emoji),
        ),
      )

    if (existing) {
      await db
        .delete(milestoneMessageReactions)
        .where(eq(milestoneMessageReactions.id, existing.id))
      return { added: false }
    }

    await db.insert(milestoneMessageReactions).values({
      messageId: data.messageId,
      memberId: member.id,
      emoji: data.emoji,
    })
    return { added: true }
  })

// ── 5.2 getPileOnReactions ──────────────────────────────────────────────

const getPileOnReactionsSchema = z.object({
  slug: z.string(),
  milestoneEventId: z.uuid(),
})

export const getPileOnReactions = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getPileOnReactionsSchema.parse(data))
  .handler(async ({ data }) => {
    const { member } = await requireWorkspaceMember(data.slug)

    const messageIds = await db
      .select({ id: milestoneMessages.id })
      .from(milestoneMessages)
      .where(eq(milestoneMessages.milestoneEventId, data.milestoneEventId))

    if (messageIds.length === 0) return {}

    const ids = messageIds.map((m) => m.id)
    const rows = await db
      .select({
        messageId: milestoneMessageReactions.messageId,
        emoji: milestoneMessageReactions.emoji,
        memberId: milestoneMessageReactions.memberId,
      })
      .from(milestoneMessageReactions)
      .where(inArray(milestoneMessageReactions.messageId, ids))

    const result: Record<
      string,
      Array<{ emoji: string; count: number; userReacted: boolean }>
    > = {}

    for (const msgId of ids) {
      const msgReactions = rows.filter((r) => r.messageId === msgId)
      const emojiMap = new Map<string, { count: number; userReacted: boolean }>()
      for (const r of msgReactions) {
        const entry = emojiMap.get(r.emoji) ?? { count: 0, userReacted: false }
        entry.count++
        if (r.memberId === member.id) entry.userReacted = true
        emojiMap.set(r.emoji, entry)
      }
      if (emojiMap.size > 0) {
        result[msgId] = Array.from(emojiMap.entries()).map(([emoji, data]) => ({
          emoji,
          ...data,
        }))
      }
    }

    return result
  })
