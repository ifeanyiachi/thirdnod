import { createFileRoute } from '@tanstack/react-router'
import { eq, and, sql, or } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  workspaces,
  workspaceMembers,
  milestoneEvents,
  workspaceMilestoneConfigs,
  customMilestoneTypes,
  nods,
  nodRecipients,
  users,
  notifications,
  pointsTransactions,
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

      // auto_post mode: create nods
      if (autoPostEntries.length > 0) {
        const insertedNods = await db
          .insert(nods)
          .values(
            autoPostEntries.map((e) => ({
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
          autoPostEntries.map((e, i) => ({
            nodId: insertedNods[i]!.id,
            recipientName: e.memberName,
            email: e.member.userEmail,
            claimedByUserId: e.member.userId,
          })),
        )

        const insertedEvents = await db
          .insert(milestoneEvents)
          .values(
            autoPostEntries.map((e, i) => ({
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
            })),
          )
          .onConflictDoNothing()
          .returning({ id: milestoneEvents.id, memberId: milestoneEvents.memberId })

        for (let i = 0; i < insertedEvents.length; i++) {
          const evt = insertedEvents[i]!
          const entry = autoPostEntries[i]!
          const pts = resolvePointsToAward(entry.config, entry.years)
          if (pts > 0) {
            await awardMilestonePoints(ws.id, evt.memberId, pts, evt.id)
            await db
              .update(milestoneEvents)
              .set({ pointsAwarded: pts })
              .where(eq(milestoneEvents.id, evt.id))
          }
        }

        stats.nodsCreated += autoPostEntries.length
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
            })),
          )
          .onConflictDoNothing()

        const activeMembers = await db
          .select({ userId: workspaceMembers.userId })
          .from(workspaceMembers)
          .where(
            and(
              eq(workspaceMembers.workspaceId, ws.id),
              eq(workspaceMembers.status, 'active'),
            ),
          )

        const teamNotifications: Array<{
          userId: string
          type: 'milestone_team_nudge'
          title: string
          body: string
          data: Record<string, unknown>
        }> = []

        for (const e of notifyTeamEntries) {
          const typeName = e.type === 'birthday' ? 'birthday' : 'work anniversary'
          for (const am of activeMembers) {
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
          })
          .onConflictDoNothing()
          .returning({ id: milestoneEvents.id })

        if (inserted.length > 0) {
          const typeName = e.type === 'birthday' ? 'birthday' : 'work anniversary'

          // Send milestone_upcoming notification to relevant parties (not the celebrant)
          const activeMembers = await db
            .select({ userId: workspaceMembers.userId })
            .from(workspaceMembers)
            .where(
              and(
                eq(workspaceMembers.workspaceId, ws.id),
                eq(workspaceMembers.status, 'active'),
              ),
            )

          const upcomingNotifications = activeMembers
            .filter((am) => am.userId !== e.member.userId)
            .map((am) => ({
              userId: am.userId,
              type: 'milestone_upcoming' as const,
              title: `${e.memberName}'s ${typeName} is in ${e.advanceDaysValue} days!`,
              body: e.config.pileOnEnabled
                ? `Add your message to ${e.memberName}'s ${typeName} card.`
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
            })
            .onConflictDoNothing()
        }

        stats.customMilestonesFound++
      }
    }

    stats.workspacesProcessed++
  }

  return stats
}
