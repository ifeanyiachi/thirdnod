import { createFileRoute } from '@tanstack/react-router'
import { eq, and, sql, or, inArray, lte, gte, isNotNull } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  workspaces,
  workspaceMembers,
  milestoneEvents,
  milestoneMessages,
  workspaceMilestoneConfigs,
  customMilestoneTypes,
  nods,
  nodRecipients,
  users,
  notifications,
  pointsTransactions,
  orgTeamMembers,
  cardSigningEvents,
  cardSigningMessages,
  cardSigningRecipients,
} from '@/lib/db/schema'
import { generateSlug } from '@/lib/slug'

export const Route = createFileRoute('/api/cron/milestones')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        if (!verifyCronSecret(request)) {
          return new Response('Unauthorized', { status: 401 })
        }

        const result = await processMilestones()
        return Response.json(result)
      },
    },
  },
})

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date)
  result.setUTCDate(result.getUTCDate() + days)
  return result
}

function formatDate(d: Date): string {
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function matchesMonthDay(
  dateStr: string,
  month: number,
  day: number,
  checkFeb29: boolean,
): boolean {
  const d = new Date(dateStr + 'T00:00:00Z')
  const m = d.getUTCMonth() + 1
  const dd = d.getUTCDate()
  if (m === month && dd === day) return true
  if (checkFeb29 && m === 2 && (dd === 28 || dd === 29)) return true
  return false
}

function renderTemplate(
  template: string | null,
  type: 'birthday' | 'work_anniversary',
  memberName: string,
  years: number | null,
  milestoneName?: string,
): string {
  if (template) {
    return template
      .replace(/\{\{memberName\}\}/g, memberName)
      .replace(/\{\{years\}\}/g, String(years ?? ''))
      .replace(/\{\{milestoneName\}\}/g, milestoneName ?? '')
  }
  if (type === 'birthday') {
    return `<p>Happy Birthday, ${memberName}! 🎂</p>`
  }
  const yearLabel = years === 1 ? 'year' : 'years'
  return `<p>Happy ${years}-${yearLabel} Work Anniversary, ${memberName}! 🎉</p>`
}

async function awardMilestonePoints(
  workspaceId: string,
  memberId: string,
  points: number,
  milestoneEventId: string,
): Promise<void> {
  if (points <= 0) return

  await db.insert(pointsTransactions).values({
    workspaceId,
    memberId,
    balanceType: 'redeemable',
    type: 'milestone_awarded',
    points,
    refType: 'milestone_event',
    refId: milestoneEventId,
  })

  await db.execute(
    sql`UPDATE workspace_members
        SET points_redeemable_balance = points_redeemable_balance + ${points},
            points_earned_lifetime = points_earned_lifetime + ${points},
            updated_at = now()
        WHERE id = ${memberId}`,
  )
}

function resolvePointsToAward(
  config: MilestoneConfig,
  yearsOfService: number | null,
): number {
  if (config.pointsTiers && yearsOfService !== null) {
    const tiers = config.pointsTiers as Record<string, number>
    const sorted = Object.entries(tiers)
      .map(([k, v]) => [parseInt(k, 10), v] as const)
      .filter(([k]) => !isNaN(k))
      .sort((a, b) => b[0] - a[0])
    for (const [threshold, pts] of sorted) {
      if (yearsOfService >= threshold) return pts
    }
  }
  return config.pointsToAward
}

type MilestoneConfig = {
  enabled: boolean
  celebrationMode: string
  advanceNoticeDays: number
  pileOnEnabled: boolean
  pileOnDeadlineDays: number
  autoPostTemplate: string | null
  pointsToAward: number
  pointsTiers: unknown
  scope: string
  scheduledPublishTime: string | null
  celebrationFormat: string
  cardTheme: string | null
}

function defaultConfig(
  ws: { autoCelebrateBirthdays: boolean | null; autoCelebrateAnniversaries: boolean | null; celebrationMode: string | null },
  type: 'birthday' | 'work_anniversary',
): MilestoneConfig {
  return {
    enabled: type === 'birthday'
      ? (ws.autoCelebrateBirthdays ?? false)
      : (ws.autoCelebrateAnniversaries ?? false),
    celebrationMode: ws.celebrationMode ?? 'auto_post',
    advanceNoticeDays: 0,
    pileOnEnabled: false,
    pileOnDeadlineDays: 0,
    autoPostTemplate: null,
    pointsToAward: 0,
    pointsTiers: null,
    scope: 'company',
    scheduledPublishTime: null,
    celebrationFormat: 'pile_on',
    cardTheme: null,
  }
}

type MemberRow = {
  memberId: string
  userId: string
  dateOfBirth: string | null
  employmentStartDate: string | null
  birthdayOptOut: boolean | null
  userName: string | null
  userNameFallback: string | null
  userEmail: string
  managerMemberId: string | null
  departmentId: string | null
}

type MilestoneEntry = {
  member: MemberRow
  memberName: string
  type: 'birthday' | 'work_anniversary'
  years: number | null
  message: string
  config: MilestoneConfig
  customMilestoneTypeId?: string
}

function computeScheduledPublishAt(eventDateStr: string, publishTime: string): Date {
  const [hh, mm] = publishTime.split(':').map(Number)
  const d = new Date(eventDateStr + 'T00:00:00Z')
  d.setUTCHours(hh!, mm!, 0, 0)
  return d
}

async function processMilestones() {
  const now = new Date()
  const month = now.getUTCMonth() + 1
  const day = now.getUTCDate()
  const year = now.getUTCFullYear()
  const todayStr = formatDate(now)
  const checkFeb29 = month === 2 && day === 28 && !isLeapYear(year)

  const stats = {
    workspacesProcessed: 0,
    birthdaysFound: 0,
    anniversariesFound: 0,
    customMilestonesFound: 0,
    nodsCreated: 0,
    notificationsSent: 0,
    scheduledForLater: 0,
    scheduledPublished: 0,
    pileOnRemindersSent: 0,
    cardsAutoGenerated: 0,
    adHocCardsClosed: 0,
    adHocCardsDelivered: 0,
    cardSigningRemindersSent: 0,
    timestamp: now.toISOString(),
  }

  const activeWorkspaces = await db
    .select({
      id: workspaces.id,
      ownerId: workspaces.ownerId,
      name: workspaces.name,
      slug: workspaces.slug,
      autoCelebrateBirthdays: workspaces.autoCelebrateBirthdays,
      autoCelebrateAnniversaries: workspaces.autoCelebrateAnniversaries,
      celebrationMode: workspaces.celebrationMode,
    })
    .from(workspaces)
    .where(
      and(
        eq(workspaces.subscriptionStatus, 'active'),
        or(
          eq(workspaces.autoCelebrateBirthdays, true),
          eq(workspaces.autoCelebrateAnniversaries, true),
        ),
      ),
    )

  for (const ws of activeWorkspaces) {
    // Load per-type configs, fall back to workspace-level defaults
    const configs = await db
      .select()
      .from(workspaceMilestoneConfigs)
      .where(eq(workspaceMilestoneConfigs.workspaceId, ws.id))

    const birthdayConfig: MilestoneConfig =
      configs.find((c) => c.milestoneType === 'birthday') ?? defaultConfig(ws, 'birthday')
    const anniversaryConfig: MilestoneConfig =
      configs.find((c) => c.milestoneType === 'work_anniversary') ?? defaultConfig(ws, 'work_anniversary')

    // Build date match conditions — check today AND advance notice windows
    const datesToCheck: Array<{ month: number; day: number; checkFeb29ForDate: boolean }> = [
      { month, day, checkFeb29ForDate: checkFeb29 },
    ]

    const advanceDays = new Set<number>()
    if (birthdayConfig.enabled && birthdayConfig.advanceNoticeDays > 0) {
      advanceDays.add(birthdayConfig.advanceNoticeDays)
    }
    if (anniversaryConfig.enabled && anniversaryConfig.advanceNoticeDays > 0) {
      advanceDays.add(anniversaryConfig.advanceNoticeDays)
    }

    for (const d of advanceDays) {
      const futureDate = addDays(now, d)
      const fm = futureDate.getUTCMonth() + 1
      const fd = futureDate.getUTCDate()
      const fCheckFeb29 = fm === 2 && fd === 28 && !isLeapYear(futureDate.getUTCFullYear())
      datesToCheck.push({ month: fm, day: fd, checkFeb29ForDate: fCheckFeb29 })
    }

    // Build SQL conditions for all date windows
    const birthdayEnabled = birthdayConfig.enabled
    const anniversaryEnabled = anniversaryConfig.enabled
    const conditions: ReturnType<typeof sql>[] = []

    for (const dt of datesToCheck) {
      const dobCond = dt.checkFeb29ForDate
        ? sql`EXTRACT(MONTH FROM ${workspaceMembers.dateOfBirth}) = 2 AND EXTRACT(DAY FROM ${workspaceMembers.dateOfBirth}) IN (28, 29)`
        : sql`EXTRACT(MONTH FROM ${workspaceMembers.dateOfBirth}) = ${dt.month} AND EXTRACT(DAY FROM ${workspaceMembers.dateOfBirth}) = ${dt.day}`
      const annivCond = dt.checkFeb29ForDate
        ? sql`EXTRACT(MONTH FROM ${workspaceMembers.employmentStartDate}) = 2 AND EXTRACT(DAY FROM ${workspaceMembers.employmentStartDate}) IN (28, 29)`
        : sql`EXTRACT(MONTH FROM ${workspaceMembers.employmentStartDate}) = ${dt.month} AND EXTRACT(DAY FROM ${workspaceMembers.employmentStartDate}) = ${dt.day}`

      if (birthdayEnabled) {
        conditions.push(sql`(${workspaceMembers.dateOfBirth} IS NOT NULL AND ${dobCond})`)
      }
      if (anniversaryEnabled) {
        conditions.push(sql`(${workspaceMembers.employmentStartDate} IS NOT NULL AND ${annivCond})`)
      }
    }

    if (conditions.length === 0) {
      stats.workspacesProcessed++
      continue
    }

    const members: MemberRow[] = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        dateOfBirth: workspaceMembers.dateOfBirth,
        employmentStartDate: workspaceMembers.employmentStartDate,
        birthdayOptOut: workspaceMembers.birthdayOptOut,
        userName: users.displayName,
        userNameFallback: users.name,
        userEmail: users.email,
        managerMemberId: workspaceMembers.managerMemberId,
        departmentId: workspaceMembers.departmentId,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(
        and(
          eq(workspaceMembers.workspaceId, ws.id),
          eq(workspaceMembers.status, 'active'),
          conditions.length === 1 ? conditions[0] : or(...conditions),
        ),
      )

    // --- Day-of entries (auto_post or notify) ---
    const dayOfEntries: MilestoneEntry[] = []
    // --- Advance notice entries (create pending events) ---
    const advanceEntries: Array<MilestoneEntry & { eventDate: string; advanceDaysValue: number }> = []

    for (const m of members) {
      const memberName = m.userName || m.userNameFallback || 'Team member'

      // Birthday — day-of
      if (birthdayEnabled && m.dateOfBirth && !(m.birthdayOptOut)) {
        if (matchesMonthDay(m.dateOfBirth, month, day, checkFeb29)) {
          dayOfEntries.push({
            member: m,
            memberName,
            type: 'birthday',
            years: null,
            message: renderTemplate(birthdayConfig.autoPostTemplate, 'birthday', memberName, null),
            config: birthdayConfig,
          })
        }
      }

      // Birthday — advance notice
      if (birthdayEnabled && m.dateOfBirth && !(m.birthdayOptOut) && birthdayConfig.advanceNoticeDays > 0) {
        const futureDate = addDays(now, birthdayConfig.advanceNoticeDays)
        const fm = futureDate.getUTCMonth() + 1
        const fd = futureDate.getUTCDate()
        const fCheck = fm === 2 && fd === 28 && !isLeapYear(futureDate.getUTCFullYear())
        if (matchesMonthDay(m.dateOfBirth, fm, fd, fCheck)) {
          const eventDateStr = formatDate(futureDate)
          advanceEntries.push({
            member: m,
            memberName,
            type: 'birthday',
            years: null,
            message: '',
            config: birthdayConfig,
            eventDate: eventDateStr,
            advanceDaysValue: birthdayConfig.advanceNoticeDays,
          })
        }
      }

      // Anniversary — day-of
      if (anniversaryEnabled && m.employmentStartDate) {
        if (matchesMonthDay(m.employmentStartDate, month, day, checkFeb29)) {
          const startDate = new Date(m.employmentStartDate + 'T00:00:00Z')
          const yearsOfService = year - startDate.getUTCFullYear()
          if (yearsOfService >= 1) {
            dayOfEntries.push({
              member: m,
              memberName,
              type: 'work_anniversary',
              years: yearsOfService,
              message: renderTemplate(anniversaryConfig.autoPostTemplate, 'work_anniversary', memberName, yearsOfService),
              config: anniversaryConfig,
            })
          }
        }
      }

      // Anniversary — advance notice
      if (anniversaryEnabled && m.employmentStartDate && anniversaryConfig.advanceNoticeDays > 0) {
        const futureDate = addDays(now, anniversaryConfig.advanceNoticeDays)
        const fm = futureDate.getUTCMonth() + 1
        const fd = futureDate.getUTCDate()
        const fCheck = fm === 2 && fd === 28 && !isLeapYear(futureDate.getUTCFullYear())
        if (matchesMonthDay(m.employmentStartDate, fm, fd, fCheck)) {
          const startDate = new Date(m.employmentStartDate + 'T00:00:00Z')
          const yearsOfService = futureDate.getUTCFullYear() - startDate.getUTCFullYear()
          if (yearsOfService >= 1) {
            const eventDateStr = formatDate(futureDate)
            advanceEntries.push({
              member: m,
              memberName,
              type: 'work_anniversary',
              years: yearsOfService,
              message: '',
              config: anniversaryConfig,
              eventDate: eventDateStr,
              advanceDaysValue: anniversaryConfig.advanceNoticeDays,
            })
          }
        }
      }
    }

    // --- Process day-of entries by celebration mode ---
    for (const e of dayOfEntries) {
      if (e.type === 'birthday') stats.birthdaysFound++
      else stats.anniversariesFound++
    }

    if (dayOfEntries.length > 0) {
      const autoPostEntries = dayOfEntries.filter((e) => e.config.celebrationMode === 'auto_post')
      const notifyManagerEntries = dayOfEntries.filter((e) => e.config.celebrationMode === 'notify_manager')
      const notifyTeamEntries = dayOfEntries.filter((e) => e.config.celebrationMode === 'notify_team')
      const notifyFallbackEntries = dayOfEntries.filter(
        (e) => !['auto_post', 'notify_manager', 'notify_team'].includes(e.config.celebrationMode),
      )

      // auto_post mode: split into immediate vs scheduled
      if (autoPostEntries.length > 0) {
        const immediateEntries = autoPostEntries.filter((e) => !e.config.scheduledPublishTime)
        const scheduledEntries = autoPostEntries.filter((e) => !!e.config.scheduledPublishTime)

        // Immediate publish (no scheduled time configured)
        if (immediateEntries.length > 0) {
          const insertedNods = await db
            .insert(nods)
            .values(
              immediateEntries.map((e) => ({
                senderId: ws.ownerId,
                workspaceId: ws.id,
                postType: 'milestone' as const,
                messageBody: e.message,
                summary: e.message.replace(/<[^>]*>/g, '').slice(0, 150),
                slug: generateSlug(e.message.replace(/<[^>]*>/g, '').replace(/[🎂🎉]/gu, '').trim()),
                status: 'published' as const,
                publishedAt: now,
                hiddenFromWall: false,
                customization: {},
              })),
            )
            .returning({ id: nods.id })

          await db.insert(nodRecipients).values(
            immediateEntries.map((e, i) => ({
              nodId: insertedNods[i]!.id,
              recipientName: e.memberName,
              email: e.member.userEmail,
              claimedByUserId: e.member.userId,
            })),
          )

          const insertedEvents = await db
            .insert(milestoneEvents)
            .values(
              immediateEntries.map((e, i) => ({
                workspaceId: ws.id,
                memberId: e.member.memberId,
                type: e.type,
                eventDate: todayStr,
                yearsOfService: e.years,
                status: 'auto_posted' as const,
                nodId: insertedNods[i]!.id,
                customMilestoneTypeId: e.customMilestoneTypeId ?? null,
                pileOnOpensAt: e.config.pileOnEnabled ? now : null,
                pileOnClosesAt: e.config.pileOnEnabled && e.config.pileOnDeadlineDays > 0
                  ? addDays(now, e.config.pileOnDeadlineDays)
                  : null,
                scope: e.config.scope,
                celebrationFormat: e.config.celebrationFormat,
                cardTheme: e.config.cardTheme,
              })),
            )
            .onConflictDoNothing()
            .returning({ id: milestoneEvents.id, memberId: milestoneEvents.memberId })

          for (let i = 0; i < insertedEvents.length; i++) {
            const evt = insertedEvents[i]!
            const entry = immediateEntries[i]!
            const pts = resolvePointsToAward(entry.config, entry.years)
            if (pts > 0) {
              await awardMilestonePoints(ws.id, evt.memberId, pts, evt.id)
              await db
                .update(milestoneEvents)
                .set({ pointsAwarded: pts })
                .where(eq(milestoneEvents.id, evt.id))
            }
          }

          stats.nodsCreated += immediateEntries.length
        }

        // Scheduled publish — create pending events, publish later
        for (const e of scheduledEntries) {
          const publishAt = computeScheduledPublishAt(todayStr, e.config.scheduledPublishTime!)
          const pileOnOpensAt = e.config.pileOnEnabled ? now : null
          const pileOnClosesAt = e.config.pileOnEnabled ? publishAt : null

          await db
            .insert(milestoneEvents)
            .values({
              workspaceId: ws.id,
              memberId: e.member.memberId,
              type: e.type,
              eventDate: todayStr,
              yearsOfService: e.years,
              status: 'pending' as const,
              customMilestoneTypeId: e.customMilestoneTypeId ?? null,
              pileOnOpensAt,
              pileOnClosesAt,
              scheduledPublishAt: publishAt,
              scope: e.config.scope,
              celebrationFormat: e.config.celebrationFormat,
              cardTheme: e.config.cardTheme,
            })
            .onConflictDoNothing()

          stats.scheduledForLater++
        }
      }

      // notify_manager mode
      if (notifyManagerEntries.length > 0) {
        await db
          .insert(milestoneEvents)
          .values(
            notifyManagerEntries.map((e) => ({
              workspaceId: ws.id,
              memberId: e.member.memberId,
              type: e.type,
              eventDate: todayStr,
              yearsOfService: e.years,
              status: 'notified' as const,
              customMilestoneTypeId: e.customMilestoneTypeId ?? null,
              scope: e.config.scope,
              celebrationFormat: e.config.celebrationFormat,
              cardTheme: e.config.cardTheme,
            })),
          )
          .onConflictDoNothing()

        // Send notifications to managers (or admins if no manager)
        const managerNotifications: Array<{
          userId: string
          type: 'milestone_manager_nudge'
          title: string
          body: string
          data: Record<string, unknown>
        }> = []

        for (const e of notifyManagerEntries) {
          const typeName = e.type === 'birthday' ? 'birthday' : 'work anniversary'
          if (e.member.managerMemberId) {
            const [manager] = await db
              .select({ userId: workspaceMembers.userId })
              .from(workspaceMembers)
              .where(eq(workspaceMembers.id, e.member.managerMemberId))
              .limit(1)
            if (manager) {
              managerNotifications.push({
                userId: manager.userId,
                type: 'milestone_manager_nudge',
                title: `${e.memberName}'s ${typeName} is today!`,
                body: `Send ${e.memberName} a recognition to celebrate their ${typeName}.`,
                data: {
                  workspaceId: ws.id,
                  workspaceSlug: ws.slug,
                  memberId: e.member.memberId,
                  memberName: e.memberName,
                  milestoneType: e.type,
                  eventDate: todayStr,
                  yearsOfService: e.years,
                },
              })
            }
          } else {
            // No manager — notify workspace admins
            const admins = await db
              .select({ userId: workspaceMembers.userId })
              .from(workspaceMembers)
              .where(
                and(
                  eq(workspaceMembers.workspaceId, ws.id),
                  eq(workspaceMembers.role, 'workspace_admin'),
                  eq(workspaceMembers.status, 'active'),
                ),
              )
            for (const admin of admins) {
              managerNotifications.push({
                userId: admin.userId,
                type: 'milestone_manager_nudge',
                title: `${e.memberName}'s ${typeName} is today!`,
                body: `Send ${e.memberName} a recognition to celebrate their ${typeName}.`,
                data: {
                  workspaceId: ws.id,
                  workspaceSlug: ws.slug,
                  memberId: e.member.memberId,
                  memberName: e.memberName,
                  milestoneType: e.type,
                  eventDate: todayStr,
                  yearsOfService: e.years,
                },
              })
            }
          }
        }

        if (managerNotifications.length > 0) {
          await db.insert(notifications).values(managerNotifications)
          stats.notificationsSent += managerNotifications.length
        }
      }

      // notify_team mode
      if (notifyTeamEntries.length > 0) {
        await db
          .insert(milestoneEvents)
          .values(
            notifyTeamEntries.map((e) => ({
              workspaceId: ws.id,
              memberId: e.member.memberId,
              type: e.type,
              eventDate: todayStr,
              yearsOfService: e.years,
              status: 'notified' as const,
              customMilestoneTypeId: e.customMilestoneTypeId ?? null,
              scope: e.config.scope,
              celebrationFormat: e.config.celebrationFormat,
              cardTheme: e.config.cardTheme,
            })),
          )
          .onConflictDoNothing()

        const teamNotifications: Array<{
          userId: string
          type: 'milestone_team_nudge'
          title: string
          body: string
          data: Record<string, unknown>
        }> = []

        for (const e of notifyTeamEntries) {
          const typeName = e.type === 'birthday' ? 'birthday' : 'work anniversary'
          const scopedMembers = await getScopedMembers(ws.id, e.member, e.config.scope)
          for (const am of scopedMembers) {
            if (am.userId === e.member.userId) continue
            teamNotifications.push({
              userId: am.userId,
              type: 'milestone_team_nudge',
              title: `${e.memberName}'s ${typeName} is today!`,
              body: `Celebrate ${e.memberName}'s ${typeName} by sending them a recognition.`,
              data: {
                workspaceId: ws.id,
                workspaceSlug: ws.slug,
                memberId: e.member.memberId,
                memberName: e.memberName,
                milestoneType: e.type,
                eventDate: todayStr,
                yearsOfService: e.years,
              },
            })
          }
        }

        if (teamNotifications.length > 0) {
          await db.insert(notifications).values(teamNotifications)
          stats.notificationsSent += teamNotifications.length
        }
      }

      // Legacy "notify" fallback (workspace-level celebrationMode without per-type config)
      if (notifyFallbackEntries.length > 0) {
        await db
          .insert(milestoneEvents)
          .values(
            notifyFallbackEntries.map((e) => ({
              workspaceId: ws.id,
              memberId: e.member.memberId,
              type: e.type,
              eventDate: todayStr,
              yearsOfService: e.years,
              status: 'notified' as const,
              scope: e.config.scope,
              celebrationFormat: e.config.celebrationFormat,
              cardTheme: e.config.cardTheme,
            })),
          )
          .onConflictDoNothing()
      }
    }

    // --- Advance notice: create pending events and send milestone_upcoming notifications ---
    if (advanceEntries.length > 0) {
      for (const e of advanceEntries) {
        const pileOnOpensAt = e.config.pileOnEnabled ? now : null
        const pileOnClosesAt =
          e.config.pileOnEnabled && e.config.pileOnDeadlineDays > 0
            ? addDays(new Date(e.eventDate + 'T00:00:00Z'), -e.config.pileOnDeadlineDays)
            : null

        const inserted = await db
          .insert(milestoneEvents)
          .values({
            workspaceId: ws.id,
            memberId: e.member.memberId,
            type: e.type,
            eventDate: e.eventDate,
            yearsOfService: e.years,
            status: 'pending' as const,
            customMilestoneTypeId: e.customMilestoneTypeId ?? null,
            pileOnOpensAt,
            pileOnClosesAt,
            scope: e.config.scope,
            celebrationFormat: e.config.celebrationFormat,
            cardTheme: e.config.cardTheme,
          })
          .onConflictDoNothing()
          .returning({ id: milestoneEvents.id })

        if (inserted.length > 0) {
          const typeName = e.type === 'birthday' ? 'birthday' : 'work anniversary'

          const scopedMembers = await getScopedMembers(ws.id, e.member, e.config.scope)

          const upcomingNotifications = scopedMembers
            .filter((am) => am.userId !== e.member.userId)
            .map((am) => ({
              userId: am.userId,
              type: 'milestone_upcoming' as const,
              title: `${e.memberName}'s ${typeName} is in ${e.advanceDaysValue} days!`,
              body: e.config.pileOnEnabled
                ? e.config.celebrationFormat === 'card_signing'
                  ? `Sign ${e.memberName}'s ${typeName} card before it closes.`
                  : `Add your message to ${e.memberName}'s ${typeName} card.`
                : `${e.memberName}'s ${typeName} is coming up on ${e.eventDate}.`,
              data: {
                workspaceId: ws.id,
                workspaceSlug: ws.slug,
                milestoneEventId: inserted[0]!.id,
                memberId: e.member.memberId,
                memberName: e.memberName,
                milestoneType: e.type,
                eventDate: e.eventDate,
                yearsOfService: e.years,
              },
            }))

          if (upcomingNotifications.length > 0) {
            await db.insert(notifications).values(upcomingNotifications)
            stats.notificationsSent += upcomingNotifications.length
          }
        }
      }
    }

    // --- Custom milestone processing ---
    const activeCustomTypes = await db
      .select()
      .from(customMilestoneTypes)
      .where(
        and(
          eq(customMilestoneTypes.workspaceId, ws.id),
          eq(customMilestoneTypes.isActive, true),
        ),
      )

    for (const ct of activeCustomTypes) {
      const customConfig = configs.find((c) => c.customMilestoneTypeId === ct.id)
      if (customConfig && !customConfig.enabled) continue

      const config: MilestoneConfig = customConfig ?? {
        enabled: true,
        celebrationMode: 'auto_post',
        advanceNoticeDays: 0,
        pileOnEnabled: false,
        pileOnDeadlineDays: 0,
        autoPostTemplate: null,
        pointsToAward: 0,
        pointsTiers: null,
        scope: 'company',
        scheduledPublishTime: null,
        celebrationFormat: 'pile_on',
        cardTheme: null,
      }

      if (ct.triggerType === 'manual') continue

      let matchingMembers: MemberRow[] = []

      if (ct.triggerType === 'days_after_employment_start' && ct.triggerDays) {
        // Find members where (today - employmentStartDate) == triggerDays
        matchingMembers = await db
          .select({
            memberId: workspaceMembers.id,
            userId: workspaceMembers.userId,
            dateOfBirth: workspaceMembers.dateOfBirth,
            employmentStartDate: workspaceMembers.employmentStartDate,
            birthdayOptOut: workspaceMembers.birthdayOptOut,
            userName: users.displayName,
            userNameFallback: users.name,
            userEmail: users.email,
            managerMemberId: workspaceMembers.managerMemberId,
            departmentId: workspaceMembers.departmentId,
          })
          .from(workspaceMembers)
          .innerJoin(users, eq(users.id, workspaceMembers.userId))
          .where(
            and(
              eq(workspaceMembers.workspaceId, ws.id),
              eq(workspaceMembers.status, 'active'),
              sql`${workspaceMembers.employmentStartDate} IS NOT NULL`,
              sql`(CURRENT_DATE - ${workspaceMembers.employmentStartDate}) = ${ct.triggerDays}`,
            ),
          )
      } else if (ct.triggerType === 'annual_employment_date') {
        // Match members where month/day of employmentStartDate == today
        const annivCond = checkFeb29
          ? sql`EXTRACT(MONTH FROM ${workspaceMembers.employmentStartDate}) = 2 AND EXTRACT(DAY FROM ${workspaceMembers.employmentStartDate}) IN (28, 29)`
          : sql`EXTRACT(MONTH FROM ${workspaceMembers.employmentStartDate}) = ${month} AND EXTRACT(DAY FROM ${workspaceMembers.employmentStartDate}) = ${day}`

        matchingMembers = await db
          .select({
            memberId: workspaceMembers.id,
            userId: workspaceMembers.userId,
            dateOfBirth: workspaceMembers.dateOfBirth,
            employmentStartDate: workspaceMembers.employmentStartDate,
            birthdayOptOut: workspaceMembers.birthdayOptOut,
            userName: users.displayName,
            userNameFallback: users.name,
            userEmail: users.email,
            managerMemberId: workspaceMembers.managerMemberId,
            departmentId: workspaceMembers.departmentId,
          })
          .from(workspaceMembers)
          .innerJoin(users, eq(users.id, workspaceMembers.userId))
          .where(
            and(
              eq(workspaceMembers.workspaceId, ws.id),
              eq(workspaceMembers.status, 'active'),
              sql`${workspaceMembers.employmentStartDate} IS NOT NULL`,
              annivCond,
            ),
          )

        // Filter by specific year if triggerDays is set
        if (ct.triggerDays) {
          matchingMembers = matchingMembers.filter((m) => {
            if (!m.employmentStartDate) return false
            const startYear = new Date(m.employmentStartDate + 'T00:00:00Z').getUTCFullYear()
            return year - startYear === ct.triggerDays
          })
        }
      }

      for (const m of matchingMembers) {
        const memberName = m.userName || m.userNameFallback || 'Team member'
        const yearsOfService = m.employmentStartDate
          ? year - new Date(m.employmentStartDate + 'T00:00:00Z').getUTCFullYear()
          : null

        const message = config.autoPostTemplate
          ? config.autoPostTemplate
              .replace(/\{\{memberName\}\}/g, memberName)
              .replace(/\{\{years\}\}/g, String(yearsOfService ?? ''))
              .replace(/\{\{milestoneName\}\}/g, ct.name)
          : `<p>${ct.icon ?? '🎯'} ${ct.name} — ${memberName}! ${yearsOfService ? `(${yearsOfService} years)` : ''}</p>`

        if (config.celebrationMode === 'auto_post') {
          const [insertedNod] = await db
            .insert(nods)
            .values({
              senderId: ws.ownerId,
              workspaceId: ws.id,
              postType: 'milestone' as const,
              messageBody: message,
              summary: message.replace(/<[^>]*>/g, '').slice(0, 150),
              slug: generateSlug(message.replace(/<[^>]*>/g, '').replace(/[🎯🎂🎉]/gu, '').trim()),
              status: 'published' as const,
              publishedAt: now,
              hiddenFromWall: false,
              customization: {},
            })
            .returning({ id: nods.id })

          await db.insert(nodRecipients).values({
            nodId: insertedNod!.id,
            recipientName: memberName,
            email: m.userEmail,
            claimedByUserId: m.userId,
          })

          const customInserted = await db
            .insert(milestoneEvents)
            .values({
              workspaceId: ws.id,
              memberId: m.memberId,
              type: 'work_anniversary' as const,
              eventDate: todayStr,
              yearsOfService,
              status: 'auto_posted' as const,
              nodId: insertedNod!.id,
              customMilestoneTypeId: ct.id,
              scope: config.scope,
              celebrationFormat: config.celebrationFormat,
              cardTheme: config.cardTheme,
            })
            .onConflictDoNothing()
            .returning({ id: milestoneEvents.id })

          if (customInserted.length > 0) {
            const pts = resolvePointsToAward(config, yearsOfService)
            if (pts > 0) {
              await awardMilestonePoints(ws.id, m.memberId, pts, customInserted[0]!.id)
              await db
                .update(milestoneEvents)
                .set({ pointsAwarded: pts })
                .where(eq(milestoneEvents.id, customInserted[0]!.id))
            }
          }

          stats.nodsCreated++
        } else {
          await db
            .insert(milestoneEvents)
            .values({
              workspaceId: ws.id,
              memberId: m.memberId,
              type: 'work_anniversary' as const,
              eventDate: todayStr,
              yearsOfService,
              status: 'notified' as const,
              customMilestoneTypeId: ct.id,
              scope: config.scope,
              celebrationFormat: config.celebrationFormat,
              cardTheme: config.cardTheme,
            })
            .onConflictDoNothing()
        }

        stats.customMilestonesFound++
      }
    }

    stats.workspacesProcessed++
  }

  // --- Scheduled publish pass: publish pending events whose time has arrived ---
  const scheduledPublishStats = await processScheduledPublish(now)
  stats.scheduledPublished += scheduledPublishStats.published

  // --- Pile-on reminder processing (across all workspaces) ---
  const pileOnReminderStats = await processPileOnReminders(now)
  stats.pileOnRemindersSent += pileOnReminderStats.remindersSent

  // --- Auto-generate cards for card-signing events whose window has closed ---
  const autoGenStats = await processCardSigningAutoGenerate(now)
  stats.cardsAutoGenerated += autoGenStats.generated

  // --- Auto-close ad-hoc card signing events whose deadline has passed ---
  const adHocAutoCloseStats = await processAdHocCardSigningAutoClose(now)
  stats.adHocCardsClosed += adHocAutoCloseStats.closed
  stats.adHocCardsDelivered += adHocAutoCloseStats.delivered

  // --- Send signing reminders for ad-hoc cards closing within 24h ---
  const cardReminderStats = await processCardSigningReminders(now)
  stats.cardSigningRemindersSent = cardReminderStats.remindersSent

  return stats
}

async function processScheduledPublish(now: Date) {
  let published = 0

  const readyEvents = await db
    .select({
      id: milestoneEvents.id,
      workspaceId: milestoneEvents.workspaceId,
      memberId: milestoneEvents.memberId,
      type: milestoneEvents.type,
      eventDate: milestoneEvents.eventDate,
      yearsOfService: milestoneEvents.yearsOfService,
      customMilestoneTypeId: milestoneEvents.customMilestoneTypeId,
      scope: milestoneEvents.scope,
      scheduledPublishAt: milestoneEvents.scheduledPublishAt,
    })
    .from(milestoneEvents)
    .where(
      and(
        eq(milestoneEvents.status, 'pending'),
        isNotNull(milestoneEvents.scheduledPublishAt),
        lte(milestoneEvents.scheduledPublishAt, now),
      ),
    )

  for (const evt of readyEvents) {
    const ws = await db
      .select({
        id: workspaces.id,
        ownerId: workspaces.ownerId,
        slug: workspaces.slug,
      })
      .from(workspaces)
      .where(eq(workspaces.id, evt.workspaceId))
      .limit(1)

    if (ws.length === 0) continue
    const workspace = ws[0]!

    const celebrant = await db
      .select({
        userId: workspaceMembers.userId,
        userName: users.displayName,
        userNameFallback: users.name,
        userEmail: users.email,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.id, evt.memberId))
      .limit(1)

    if (celebrant.length === 0) continue
    const member = celebrant[0]!
    const memberName = member.userName || member.userNameFallback || 'Team member'

    const message = renderTemplate(
      null,
      evt.type as 'birthday' | 'work_anniversary',
      memberName,
      evt.yearsOfService,
    )

    const [insertedNod] = await db
      .insert(nods)
      .values({
        senderId: workspace.ownerId,
        workspaceId: workspace.id,
        postType: 'milestone' as const,
        messageBody: message,
        summary: message.replace(/<[^>]*>/g, '').slice(0, 150),
        slug: generateSlug(message.replace(/<[^>]*>/g, '').replace(/[🎂🎉]/gu, '').trim()),
        status: 'published' as const,
        publishedAt: now,
        hiddenFromWall: false,
        customization: {},
      })
      .returning({ id: nods.id })

    await db.insert(nodRecipients).values({
      nodId: insertedNod!.id,
      recipientName: memberName,
      email: member.userEmail,
      claimedByUserId: member.userId,
    })

    const config = await db
      .select({ pointsToAward: workspaceMilestoneConfigs.pointsToAward, pointsTiers: workspaceMilestoneConfigs.pointsTiers })
      .from(workspaceMilestoneConfigs)
      .where(
        and(
          eq(workspaceMilestoneConfigs.workspaceId, workspace.id),
          evt.customMilestoneTypeId
            ? eq(workspaceMilestoneConfigs.customMilestoneTypeId, evt.customMilestoneTypeId)
            : eq(workspaceMilestoneConfigs.milestoneType, evt.type as 'birthday' | 'work_anniversary'),
        ),
      )
      .limit(1)

    let pointsAwarded = 0
    if (config.length > 0) {
      const cfg = config[0]!
      const pts = resolvePointsToAward(
        { ...cfg, enabled: true, celebrationMode: 'auto_post', advanceNoticeDays: 0, pileOnEnabled: false, pileOnDeadlineDays: 0, autoPostTemplate: null, scope: 'company', scheduledPublishTime: null } as MilestoneConfig,
        evt.yearsOfService,
      )
      if (pts > 0) {
        await awardMilestonePoints(workspace.id, evt.memberId, pts, evt.id)
        pointsAwarded = pts
      }
    }

    await db
      .update(milestoneEvents)
      .set({
        status: 'auto_posted',
        nodId: insertedNod!.id,
        pointsAwarded,
        updatedAt: now,
      })
      .where(eq(milestoneEvents.id, evt.id))

    published++
  }

  return { published }
}

async function getScopedMembers(
  workspaceId: string,
  celebrant: { memberId: string; departmentId: string | null },
  scope: string,
): Promise<Array<{ userId: string; memberId: string }>> {
  if (scope === 'department' && celebrant.departmentId) {
    return db
      .select({
        userId: workspaceMembers.userId,
        memberId: workspaceMembers.id,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, workspaceId),
          eq(workspaceMembers.status, 'active'),
          eq(workspaceMembers.departmentId, celebrant.departmentId),
        ),
      )
  }

  if (scope === 'team') {
    const celebrantTeams = await db
      .select({ teamId: orgTeamMembers.teamId })
      .from(orgTeamMembers)
      .where(eq(orgTeamMembers.memberId, celebrant.memberId))

    if (celebrantTeams.length > 0) {
      const teamIds = celebrantTeams.map((t) => t.teamId)
      const teammates = await db
        .select({
          userId: workspaceMembers.userId,
          memberId: workspaceMembers.id,
        })
        .from(workspaceMembers)
        .innerJoin(orgTeamMembers, eq(orgTeamMembers.memberId, workspaceMembers.id))
        .where(
          and(
            eq(workspaceMembers.workspaceId, workspaceId),
            eq(workspaceMembers.status, 'active'),
            inArray(orgTeamMembers.teamId, teamIds),
          ),
        )

      const unique = new Map<string, { userId: string; memberId: string }>()
      for (const t of teammates) {
        unique.set(t.memberId, t)
      }
      return [...unique.values()]
    }
  }

  return db
    .select({
      userId: workspaceMembers.userId,
      memberId: workspaceMembers.id,
    })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.workspaceId, workspaceId),
        eq(workspaceMembers.status, 'active'),
      ),
    )
}

async function processPileOnReminders(now: Date) {
  let remindersSent = 0

  const eligibleEvents = await db
    .select({
      id: milestoneEvents.id,
      workspaceId: milestoneEvents.workspaceId,
      memberId: milestoneEvents.memberId,
      type: milestoneEvents.type,
      pileOnOpensAt: milestoneEvents.pileOnOpensAt,
      pileOnClosesAt: milestoneEvents.pileOnClosesAt,
      nodId: milestoneEvents.nodId,
      scope: milestoneEvents.scope,
      celebrationFormat: milestoneEvents.celebrationFormat,
    })
    .from(milestoneEvents)
    .where(
      and(
        inArray(milestoneEvents.status, ['auto_posted', 'notified']),
        isNotNull(milestoneEvents.pileOnOpensAt),
        isNotNull(milestoneEvents.pileOnClosesAt),
        lte(milestoneEvents.pileOnOpensAt, now),
        gte(milestoneEvents.pileOnClosesAt, now),
        eq(milestoneEvents.pileOnReminderSent, false),
      ),
    )

  for (const evt of eligibleEvents) {
    if (!evt.pileOnOpensAt || !evt.pileOnClosesAt) continue

    const midpoint = new Date(
      (evt.pileOnOpensAt.getTime() + evt.pileOnClosesAt.getTime()) / 2,
    )
    if (now < midpoint) continue

    const celebrantMember = await db
      .select({
        userId: workspaceMembers.userId,
        memberId: workspaceMembers.id,
        userName: users.displayName,
        userNameFallback: users.name,
        departmentId: workspaceMembers.departmentId,
      })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.id, evt.memberId))
      .limit(1)

    if (celebrantMember.length === 0) continue
    const celebrant = celebrantMember[0]!
    const celebrantName =
      celebrant.userName || celebrant.userNameFallback || 'Team member'

    const existingContributors = await db
      .select({ authorMemberId: milestoneMessages.authorMemberId })
      .from(milestoneMessages)
      .where(eq(milestoneMessages.milestoneEventId, evt.id))

    const contributorMemberIds = new Set(
      existingContributors.map((c) => c.authorMemberId),
    )

    const activeMembers = await getScopedMembers(
      evt.workspaceId,
      { memberId: celebrant.memberId, departmentId: celebrant.departmentId },
      evt.scope,
    )

    const timeRemaining = formatTimeRemaining(
      evt.pileOnClosesAt.getTime() - now.getTime(),
    )

    const isCardSigning = evt.celebrationFormat === 'card_signing'
    const typeName = evt.type === 'birthday' ? 'birthday' : 'work anniversary'

    const reminderNotifications = activeMembers
      .filter(
        (m) =>
          m.userId !== celebrant.userId &&
          !contributorMemberIds.has(m.memberId),
      )
      .map((m) => ({
        userId: m.userId,
        type: 'milestone_pile_on_reminder' as const,
        title: isCardSigning
          ? `Sign ${celebrantName}'s ${typeName} card!`
          : `Don't forget to wish ${celebrantName}!`,
        body: isCardSigning
          ? `${celebrantName}'s ${typeName} card closes in ${timeRemaining}. Add your signature!`
          : `${celebrantName}'s ${typeName} pile-on closes in ${timeRemaining}. Add your message!`,
        data: {
          workspaceId: evt.workspaceId,
          milestoneEventId: evt.id,
          memberId: evt.memberId,
          memberName: celebrantName,
          milestoneType: evt.type,
          nodId: evt.nodId,
        },
      }))

    if (reminderNotifications.length > 0) {
      await db.insert(notifications).values(reminderNotifications)
      remindersSent += reminderNotifications.length
    }

    await db
      .update(milestoneEvents)
      .set({ pileOnReminderSent: true, updatedAt: now })
      .where(eq(milestoneEvents.id, evt.id))
  }

  return { remindersSent }
}

async function processCardSigningAutoGenerate(now: Date) {
  let generated = 0

  const closedEvents = await db
    .select({
      id: milestoneEvents.id,
      workspaceId: milestoneEvents.workspaceId,
      memberId: milestoneEvents.memberId,
      type: milestoneEvents.type,
      cardAccessToken: milestoneEvents.cardAccessToken,
      cardGeneratedAt: milestoneEvents.cardGeneratedAt,
    })
    .from(milestoneEvents)
    .where(
      and(
        inArray(milestoneEvents.status, ['auto_posted', 'notified']),
        isNotNull(milestoneEvents.pileOnClosesAt),
        lte(milestoneEvents.pileOnClosesAt, now),
        sql`${milestoneEvents.cardGeneratedAt} IS NULL`,
        eq(milestoneEvents.celebrationFormat, 'card_signing'),
      ),
    )

  for (const evt of closedEvents) {
    const msgCount = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(milestoneMessages)
      .where(eq(milestoneMessages.milestoneEventId, evt.id))

    if ((msgCount[0]?.count ?? 0) === 0) continue

    const token = evt.cardAccessToken ?? crypto.randomUUID().replace(/-/g, '')
    const cardUrl = `/milestone-card/${token}`

    await db
      .update(milestoneEvents)
      .set({
        cardGeneratedAt: now,
        cardUrl,
        cardAccessToken: token,
        updatedAt: now,
      })
      .where(eq(milestoneEvents.id, evt.id))

    const [celebrant] = await db
      .select({ email: users.email, name: users.name, displayName: users.displayName })
      .from(workspaceMembers)
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(workspaceMembers.id, evt.memberId))

    if (celebrant?.email) {
      const name = celebrant.displayName || celebrant.name || 'there'
      const typeName = evt.type === 'birthday' ? 'birthday' : 'milestone'
      const { sendEmail, escapeHtml } = await import('@/lib/email')
      await sendEmail({
        to: celebrant.email,
        subject: `Your ${typeName} card is ready!`,
        html: `<p>Hi ${escapeHtml(name)},</p><p>Your team signed a ${typeName} card for you!</p><p><a href="${process.env.BETTER_AUTH_URL ?? ''}${cardUrl}">View Your Card</a></p>`,
      })
    }

    generated++
  }

  return { generated }
}

async function processAdHocCardSigningAutoClose(now: Date) {
  let closed = 0
  let delivered = 0

  const expiredCards = await db
    .select({
      id: cardSigningEvents.id,
      workspaceId: cardSigningEvents.workspaceId,
      createdByMemberId: cardSigningEvents.createdByMemberId,
      title: cardSigningEvents.title,
      occasionType: cardSigningEvents.occasionType,
      cardTheme: cardSigningEvents.cardTheme,
      pointsToAward: cardSigningEvents.pointsToAward,
    })
    .from(cardSigningEvents)
    .where(
      and(
        eq(cardSigningEvents.status, 'open'),
        isNotNull(cardSigningEvents.closesAt),
        lte(cardSigningEvents.closesAt, now),
      ),
    )

  for (const card of expiredCards) {
    const [sigCount] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(cardSigningMessages)
      .where(eq(cardSigningMessages.cardEventId, card.id))

    const count = sigCount?.count ?? 0

    if (count === 0) {
      await db
        .update(cardSigningEvents)
        .set({ status: 'closed', closedAt: now, updatedAt: now })
        .where(eq(cardSigningEvents.id, card.id))
      closed++
      continue
    }

    // Close and auto-deliver
    const token = crypto.randomUUID().replace(/-/g, '')
    const cardUrl = `/card/${token}`

    const recipients = await db
      .select({
        memberId: cardSigningRecipients.memberId,
        userId: workspaceMembers.userId,
        name: users.displayName,
        userName: users.name,
        email: users.email,
      })
      .from(cardSigningRecipients)
      .innerJoin(workspaceMembers, eq(workspaceMembers.id, cardSigningRecipients.memberId))
      .innerJoin(users, eq(users.id, workspaceMembers.userId))
      .where(eq(cardSigningRecipients.cardEventId, card.id))

    const [creator] = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.id, card.createdByMemberId))

    const senderId = creator?.userId ?? recipients[0]?.userId

    if (!senderId) {
      await db
        .update(cardSigningEvents)
        .set({ status: 'closed', closedAt: now, updatedAt: now })
        .where(eq(cardSigningEvents.id, card.id))
      closed++
      continue
    }

    const nodSlug = generateSlug(`card-${card.title}`)
    const [newNod] = await db
      .insert(nods)
      .values({
        senderId,
        workspaceId: card.workspaceId,
        status: 'published',
        postType: 'card_signing',
        messageBody: card.title,
        slug: nodSlug,
        metadata: {
          cardEventId: card.id,
          occasionType: card.occasionType,
          title: card.title,
          cardTheme: card.cardTheme,
          recipientCount: recipients.length,
          signatureCount: count,
          cardAccessToken: token,
        },
        publishedAt: now,
        hiddenFromWall: false,
        customization: {},
      })
      .returning({ id: nods.id })

    for (const r of recipients) {
      await db.insert(nodRecipients).values({
        nodId: newNod.id,
        recipientName: r.name ?? r.userName ?? 'Team Member',
        email: r.email,
        claimedByUserId: r.userId,
      })
    }

    await db
      .update(cardSigningEvents)
      .set({
        status: 'delivered',
        closedAt: now,
        deliveredAt: now,
        cardAccessToken: token,
        cardUrl,
        nodId: newNod.id,
        updatedAt: now,
      })
      .where(eq(cardSigningEvents.id, card.id))

    // Award points to signers
    if (card.pointsToAward && card.pointsToAward > 0) {
      const signers = await db
        .select({ memberId: cardSigningMessages.authorMemberId })
        .from(cardSigningMessages)
        .where(eq(cardSigningMessages.cardEventId, card.id))

      for (const signer of signers) {
        await awardMilestonePoints(
          card.workspaceId,
          signer.memberId,
          card.pointsToAward,
          card.id,
        )
      }
    }

    // Notify recipients
    for (const r of recipients) {
      await db.insert(notifications).values({
        userId: r.userId,
        type: 'card_delivered',
        title: 'You received a card!',
        body: `Your team signed a card for you: ${card.title}`,
        data: {
          workspaceSlug: null,
          cardEventId: card.id,
          cardUrl,
        },
      })
    }

    closed++
    delivered++
  }

  return { closed, delivered }
}

function formatTimeRemaining(ms: number): string {
  const hours = Math.floor(ms / (1000 * 60 * 60))
  if (hours >= 24) {
    const days = Math.floor(hours / 24)
    return `${days} day${days === 1 ? '' : 's'}`
  }
  if (hours >= 1) return `${hours} hour${hours === 1 ? '' : 's'}`
  const minutes = Math.max(1, Math.floor(ms / (1000 * 60)))
  return `${minutes} minute${minutes === 1 ? '' : 's'}`
}

async function processCardSigningReminders(now: Date) {
  let remindersSent = 0

  const twentyFourHoursFromNow = new Date(now.getTime() + 24 * 60 * 60 * 1000)

  // Find open cards that close within 24h and haven't sent a reminder yet
  const eligibleCards = await db
    .select({
      id: cardSigningEvents.id,
      workspaceId: cardSigningEvents.workspaceId,
      title: cardSigningEvents.title,
      closesAt: cardSigningEvents.closesAt,
    })
    .from(cardSigningEvents)
    .where(
      and(
        eq(cardSigningEvents.status, 'open'),
        eq(cardSigningEvents.reminderSent, false),
        isNotNull(cardSigningEvents.closesAt),
        lte(cardSigningEvents.closesAt, twentyFourHoursFromNow),
        gte(cardSigningEvents.closesAt, now),
      ),
    )

  for (const card of eligibleCards) {
    // Get recipients (to exclude them from reminders)
    const recipientRows = await db
      .select({ memberId: cardSigningRecipients.memberId })
      .from(cardSigningRecipients)
      .where(eq(cardSigningRecipients.cardEventId, card.id))
    const recipientMemberIds = new Set(recipientRows.map((r) => r.memberId))

    // Get members who already signed
    const signerRows = await db
      .select({ authorMemberId: cardSigningMessages.authorMemberId })
      .from(cardSigningMessages)
      .where(eq(cardSigningMessages.cardEventId, card.id))
    const signerMemberIds = new Set(signerRows.map((s) => s.authorMemberId))

    // Get all active workspace members
    const allMembers = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
      })
      .from(workspaceMembers)
      .where(
        and(
          eq(workspaceMembers.workspaceId, card.workspaceId),
          eq(workspaceMembers.status, 'active'),
        ),
      )

    const timeRemaining = formatTimeRemaining(
      card.closesAt!.getTime() - now.getTime(),
    )

    const reminderNotifications = allMembers
      .filter(
        (m) =>
          !recipientMemberIds.has(m.memberId) &&
          !signerMemberIds.has(m.memberId),
      )
      .map((m) => ({
        userId: m.userId,
        type: 'card_signing_reminder' as const,
        title: `Don't forget to sign the card!`,
        body: `"${card.title}" closes in ${timeRemaining}. Add your message!`,
        data: {
          workspaceId: card.workspaceId,
          cardEventId: card.id,
        },
      }))

    if (reminderNotifications.length > 0) {
      await db.insert(notifications).values(reminderNotifications)
      remindersSent += reminderNotifications.length
    }

    await db
      .update(cardSigningEvents)
      .set({ reminderSent: true, updatedAt: now })
      .where(eq(cardSigningEvents.id, card.id))
  }

  return { remindersSent }
}
