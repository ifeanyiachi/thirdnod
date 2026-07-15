import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { and, count, desc, eq, lt, sql } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import { notifications, notificationPreferences } from './db/schema'

// ── createNotification ───────────────────────────────────────────────

type CreateNotificationInput = {
  userId: string
  type: (typeof notifications.$inferInsert)['type']
  title: string
  body?: string | null
  data?: Record<string, unknown>
}

export async function createNotification({
  userId,
  type,
  title,
  body,
  data,
}: CreateNotificationInput): Promise<string | null> {
  const [pref] = await db
    .select({ inAppEnabled: notificationPreferences.inAppEnabled })
    .from(notificationPreferences)
    .where(
      and(
        eq(notificationPreferences.userId, userId),
        eq(notificationPreferences.eventType, type),
      ),
    )

  if (pref && pref.inAppEnabled === false) return null

  const [row] = await db
    .insert(notifications)
    .values({ userId, type, title, body, data: data ?? {} })
    .returning({ id: notifications.id })

  return row!.id
}

// ── getNotifications ─────────────────────────────────────────────────

const getNotificationsSchema = z.object({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(50).optional(),
})

export const getNotifications = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => getNotificationsSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id
    const limit = data.limit ?? 20

    const conditions = [eq(notifications.userId, userId)]
    if (data.cursor) {
      conditions.push(lt(notifications.createdAt, new Date(data.cursor)))
    }

    const rows = await db
      .select({
        id: notifications.id,
        type: notifications.type,
        title: notifications.title,
        body: notifications.body,
        data: notifications.data,
        isRead: notifications.isRead,
        createdAt: notifications.createdAt,
      })
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.createdAt))
      .limit(limit + 1)

    let nextCursor: string | null = null
    if (rows.length > limit) {
      rows.pop()
      nextCursor = rows[rows.length - 1]!.createdAt!.toISOString()
    }

    const items = rows.map((r) => ({
      ...r,
      data: (r.data ?? {}) as Record<string, string | number | boolean | null>,
      createdAt: r.createdAt?.toISOString() ?? null,
    }))

    const [unread] = await db
      .select({ value: count() })
      .from(notifications)
      .where(
        and(eq(notifications.userId, userId), eq(notifications.isRead, false)),
      )

    return {
      items,
      nextCursor,
      unreadCount: Number(unread!.value),
    }
  })

// ── markNotificationRead ─────────────────────────────────────────────

const markReadSchema = z.object({
  notificationId: z.uuid(),
})

export const markNotificationRead = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => markReadSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()

    await db
      .update(notifications)
      .set({ isRead: true, readAt: sql`now()` })
      .where(
        and(
          eq(notifications.id, data.notificationId),
          eq(notifications.userId, session.user.id),
        ),
      )

    return { success: true }
  })

// ── markAllNotificationsRead ─────────────────────────────────────────

export const markAllNotificationsRead = createServerFn({ method: 'POST' })
  .handler(async () => {
    const session = await ensureSession()

    await db
      .update(notifications)
      .set({ isRead: true, readAt: sql`now()` })
      .where(
        and(
          eq(notifications.userId, session.user.id),
          eq(notifications.isRead, false),
        ),
      )

    return { success: true }
  })

// ── getUnreadCount ───────────────────────────────────────────────────

export const getUnreadCount = createServerFn({ method: 'GET' })
  .handler(async () => {
    const session = await ensureSession()

    const [row] = await db
      .select({ value: count() })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, session.user.id),
          eq(notifications.isRead, false),
        ),
      )

    return { count: Number(row!.value) }
  })
