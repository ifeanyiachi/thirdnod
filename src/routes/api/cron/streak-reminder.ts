import { createFileRoute } from '@tanstack/react-router'
import { and, eq, sql, gte, lte } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  streakRecords,
  workspaceMembers,
  workspaces,
  users,
  notifications,
} from '@/lib/db/schema'
import { createNotification } from '@/lib/notification.functions'
import { sendStreakReminderEmail } from '@/lib/services/email-dispatch'

export const Route = createFileRoute('/api/cron/streak-reminder')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        const cronSecret = process.env.CRON_SECRET
        if (cronSecret) {
          const authHeader = request.headers.get('authorization')
          if (authHeader !== `Bearer ${cronSecret}`) {
            return new Response('Unauthorized', { status: 401 })
          }
        }

        try {
          const result = await processStreakReminders()
          return Response.json(result)
        } catch (error) {
          console.error('Streak reminder cron failed:', error)
          return new Response('Internal Server Error', { status: 500 })
        }
      },
    },
  },
})

async function processStreakReminders() {
  const today = new Date()
  const todayStr = today.toISOString().split('T')[0]!

  // Find members with streak >= 2 whose last activity was 5-6 days ago
  // (gives them 1-2 days before the week boundary to act)
  const fiveDaysAgo = new Date(today)
  fiveDaysAgo.setDate(fiveDaysAgo.getDate() - 6)
  const sixDaysAgo = new Date(today)
  sixDaysAgo.setDate(sixDaysAgo.getDate() - 7)

  const fiveDaysStr = fiveDaysAgo.toISOString().split('T')[0]!
  const sixDaysStr = sixDaysAgo.toISOString().split('T')[0]!

  const staleStreaks = await db
    .select({
      memberId: streakRecords.memberId,
      currentStreak: streakRecords.currentStreak,
      lastActivityDate: streakRecords.lastActivityDate,
      userId: workspaceMembers.userId,
      workspaceId: workspaceMembers.workspaceId,
    })
    .from(streakRecords)
    .innerJoin(workspaceMembers, eq(workspaceMembers.id, streakRecords.memberId))
    .where(
      and(
        eq(streakRecords.streakType, 'weekly_recognition'),
        sql`${streakRecords.currentStreak} >= 2`,
        lte(streakRecords.lastActivityDate, fiveDaysStr),
        gte(streakRecords.lastActivityDate, sixDaysStr),
      ),
    )

  let sent = 0
  let skipped = 0

  for (const streak of staleStreaks) {
    // Frequency cap: check if we already sent a streak_reminder to this user in the last 7 days
    const [recentReminder] = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, streak.userId),
          eq(notifications.type, 'streak_reminder'),
          sql`${notifications.createdAt} > now() - interval '7 days'`,
        ),
      )
      .limit(1)

    if (recentReminder) {
      skipped++
      continue
    }

    const [user] = await db
      .select({ name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, streak.userId))
      .limit(1)

    const [ws] = await db
      .select({ name: workspaces.name, slug: workspaces.slug })
      .from(workspaces)
      .where(eq(workspaces.id, streak.workspaceId))
      .limit(1)

    if (!user || !ws) {
      skipped++
      continue
    }

    const currentStreak = streak.currentStreak ?? 0

    await createNotification({
      userId: streak.userId,
      type: 'streak_reminder',
      title: `🔥 Your ${currentStreak}-week streak is at risk!`,
      body: `You haven't sent a recognition in ${ws.name} this week. Send one to keep your streak alive!`,
      data: { currentStreak, workspaceSlug: ws.slug },
    })

    sendStreakReminderEmail({
      recipientEmail: user.email,
      recipientName: user.name ?? 'there',
      currentStreak,
      workspaceName: ws.name,
      workspaceSlug: ws.slug,
    }).catch(console.error)

    sent++
  }

  return { sent, skipped, processedAt: todayStr }
}
