import { createFileRoute } from '@tanstack/react-router'
import { eq, and, sql, or } from 'drizzle-orm'
import { verifyCronSecret } from '@/lib/cron-auth'
import { db } from '@/lib/db'
import {
  workspaces,
  workspaceMembers,
  milestoneEvents,
  nods,
  nodRecipients,
  users,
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

async function processMilestones() {
  const now = new Date()
  const month = now.getUTCMonth() + 1
  const day = now.getUTCDate()
  const year = now.getUTCFullYear()
  const todayStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`

  const checkFeb29 = month === 2 && day === 28 && !isLeapYear(year)

  let workspacesProcessed = 0
  let birthdaysFound = 0
  let anniversariesFound = 0
  let nodsCreated = 0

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
    const birthdayCondition = checkFeb29
      ? sql`EXTRACT(MONTH FROM ${workspaceMembers.dateOfBirth}) = 2 AND EXTRACT(DAY FROM ${workspaceMembers.dateOfBirth}) IN (28, 29)`
      : sql`EXTRACT(MONTH FROM ${workspaceMembers.dateOfBirth}) = ${month} AND EXTRACT(DAY FROM ${workspaceMembers.dateOfBirth}) = ${day}`

    const anniversaryCondition = checkFeb29
      ? sql`EXTRACT(MONTH FROM ${workspaceMembers.employmentStartDate}) = 2 AND EXTRACT(DAY FROM ${workspaceMembers.employmentStartDate}) IN (28, 29)`
      : sql`EXTRACT(MONTH FROM ${workspaceMembers.employmentStartDate}) = ${month} AND EXTRACT(DAY FROM ${workspaceMembers.employmentStartDate}) = ${day}`

    const conditions = []
    if (ws.autoCelebrateBirthdays) {
      conditions.push(sql`(${workspaceMembers.dateOfBirth} IS NOT NULL AND ${birthdayCondition})`)
    }
    if (ws.autoCelebrateAnniversaries) {
      conditions.push(sql`(${workspaceMembers.employmentStartDate} IS NOT NULL AND ${anniversaryCondition})`)
    }
    if (conditions.length === 0) continue

    const members = await db
      .select({
        memberId: workspaceMembers.id,
        userId: workspaceMembers.userId,
        dateOfBirth: workspaceMembers.dateOfBirth,
        employmentStartDate: workspaceMembers.employmentStartDate,
        userName: users.displayName,
        userNameFallback: users.name,
        userEmail: users.email,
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

    type MilestoneEntry = {
      member: typeof members[number]
      memberName: string
      type: 'birthday' | 'work_anniversary'
      years: number | null
      message: string
    }

    const entries: MilestoneEntry[] = []

    for (const m of members) {
      const memberName = m.userName || m.userNameFallback || 'Team member'

      if (ws.autoCelebrateBirthdays && m.dateOfBirth) {
        const dobMonth = new Date(m.dateOfBirth + 'T00:00:00Z').getUTCMonth() + 1
        const dobDay = new Date(m.dateOfBirth + 'T00:00:00Z').getUTCDate()
        if (dobMonth === month && dobDay === day || (checkFeb29 && dobMonth === 2 && (dobDay === 28 || dobDay === 29))) {
          entries.push({
            member: m,
            memberName,
            type: 'birthday',
            years: null,
            message: `Happy Birthday, ${memberName}! 🎂`,
          })
        }
      }

      if (ws.autoCelebrateAnniversaries && m.employmentStartDate) {
        const startDate = new Date(m.employmentStartDate + 'T00:00:00Z')
        const startMonth = startDate.getUTCMonth() + 1
        const startDay = startDate.getUTCDate()
        if (startMonth === month && startDay === day || (checkFeb29 && startMonth === 2 && (startDay === 28 || startDay === 29))) {
          const yearsOfService = year - startDate.getUTCFullYear()
          if (yearsOfService >= 1) {
            entries.push({
              member: m,
              memberName,
              type: 'work_anniversary',
              years: yearsOfService,
              message: `Happy ${yearsOfService}-Year Work Anniversary, ${memberName}! 🎉`,
            })
          }
        }
      }
    }

    for (const e of entries) {
      if (e.type === 'birthday') birthdaysFound++
      else anniversariesFound++
    }

    if (entries.length === 0) {
      workspacesProcessed++
      continue
    }

    if (ws.celebrationMode === 'auto_post') {
      const insertedNods = await db
        .insert(nods)
        .values(
          entries.map((e) => ({
            senderId: ws.ownerId,
            workspaceId: ws.id,
            messageBody: `<p>${e.message}</p>`,
            summary: e.message.slice(0, 150),
            slug: generateSlug(e.message.replace(/[🎂🎉]/gu, '').trim()),
            status: 'published' as const,
            publishedAt: now,
            hiddenFromWall: false,
            customization: {},
          })),
        )
        .returning({ id: nods.id })

      await db.insert(nodRecipients).values(
        entries.map((e, i) => ({
          nodId: insertedNods[i]!.id,
          recipientName: e.memberName,
          email: e.member.userEmail,
          claimedByUserId: e.member.userId,
        })),
      )

      await db
        .insert(milestoneEvents)
        .values(
          entries.map((e, i) => ({
            workspaceId: ws.id,
            memberId: e.member.memberId,
            type: e.type,
            eventDate: todayStr,
            yearsOfService: e.years,
            status: 'auto_posted' as const,
            nodId: insertedNods[i]!.id,
          })),
        )
        .onConflictDoNothing()

      nodsCreated += entries.length
    } else {
      await db
        .insert(milestoneEvents)
        .values(
          entries.map((e) => ({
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

    workspacesProcessed++
  }

  return {
    workspacesProcessed,
    birthdaysFound,
    anniversariesFound,
    nodsCreated,
    timestamp: now.toISOString(),
  }
}
