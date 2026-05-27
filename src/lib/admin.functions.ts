import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { eq, desc, count, and, isNull, gte, inArray } from 'drizzle-orm'
import { auth } from './auth'
import { db } from './db'
import {
  users,
  notes,
  flagReports,
  giftCardTransactions,
  orders,
  physicalDeliveryOrders,
  designAssets,
  fonts,
  noteTemplates,
  noteSwatches,
} from './db/schema'

async function requireAdmin() {
  const headers = getRequestHeaders()
  const session = await auth.api.getSession({ headers })
  if (!session) throw new Error('Unauthorized')
  const [row] = await db
    .select({ adminRole: users.adminRole })
    .from(users)
    .where(eq(users.id, session.user.id))
    .limit(1)
  if (!row?.adminRole) throw new Error('Forbidden')
  return session.user.id
}

export const getAdminSession = createServerFn({ method: 'GET' }).handler(
  async () => {
    const headers = getRequestHeaders()
    const session = await auth.api.getSession({ headers })
    if (!session) return null
    const [row] = await db
      .select({ adminRole: users.adminRole })
      .from(users)
      .where(eq(users.id, session.user.id))
      .limit(1)
    if (!row?.adminRole) return null
    return { user: { ...session.user, adminRole: row.adminRole } }
  },
)

// ── Dashboard ────────────────────────────────────────────────────────────────

export const getAdminDashboardStats = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireAdmin()

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfWeek = new Date(startOfToday)
  startOfWeek.setDate(startOfToday.getDate() - startOfToday.getDay())
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  const [
    [totalUsersRow],
    [todayUsersRow],
    [weekUsersRow],
    [monthUsersRow],
    [publishedNotesRow],
    [pendingNotesRow],
    [flaggedNotesRow],
    [giftCardTxRow],
    [ordersRow],
    [physicalRow],
  ] = await Promise.all([
    db.select({ value: count() }).from(users).where(isNull(users.deletedAt)),
    db
      .select({ value: count() })
      .from(users)
      .where(and(isNull(users.deletedAt), gte(users.createdAt, startOfToday))),
    db
      .select({ value: count() })
      .from(users)
      .where(and(isNull(users.deletedAt), gte(users.createdAt, startOfWeek))),
    db
      .select({ value: count() })
      .from(users)
      .where(and(isNull(users.deletedAt), gte(users.createdAt, startOfMonth))),
    db
      .select({ value: count() })
      .from(notes)
      .where(and(eq(notes.status, 'published'), isNull(notes.deletedAt))),
    db
      .select({ value: count() })
      .from(notes)
      .where(
        and(
          inArray(notes.status, ['draft', 'pending_checkout']),
          isNull(notes.deletedAt),
        ),
      ),
    db
      .select({ value: count() })
      .from(flagReports)
      .where(eq(flagReports.status, 'pending')),
    db.select({ value: count() }).from(giftCardTransactions),
    db.select({ value: count() }).from(orders),
    db.select({ value: count() }).from(physicalDeliveryOrders),
  ])

  return {
    totalUsers: totalUsersRow?.value ?? 0,
    todayUsers: todayUsersRow?.value ?? 0,
    weekUsers: weekUsersRow?.value ?? 0,
    monthUsers: monthUsersRow?.value ?? 0,
    publishedNotes: publishedNotesRow?.value ?? 0,
    pendingNotes: pendingNotesRow?.value ?? 0,
    flaggedNotes: flaggedNotesRow?.value ?? 0,
    giftCardTransactions: giftCardTxRow?.value ?? 0,
    shopOrders: ordersRow?.value ?? 0,
    physicalDeliveries: physicalRow?.value ?? 0,
  }
})

export const getAdminActivityFeed = createServerFn({
  method: 'GET',
}).handler(async () => {
  await requireAdmin()

  const [recentUsers, recentNotes] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, createdAt: users.createdAt })
      .from(users)
      .where(isNull(users.deletedAt))
      .orderBy(desc(users.createdAt))
      .limit(15),
    db
      .select({
        id: notes.id,
        summary: notes.summary,
        publishedAt: notes.publishedAt,
      })
      .from(notes)
      .where(and(eq(notes.status, 'published'), isNull(notes.deletedAt)))
      .orderBy(desc(notes.publishedAt))
      .limit(15),
  ])

  type FeedItem = {
    id: string
    type: 'signup' | 'note_published'
    title: string
    time: Date | null
  }

  const feed: FeedItem[] = [
    ...recentUsers.map((u) => ({
      id: `user-${u.id}`,
      type: 'signup' as const,
      title: `${u.name} signed up`,
      time: u.createdAt,
    })),
    ...recentNotes.map((n) => ({
      id: `note-${n.id}`,
      type: 'note_published' as const,
      title: `Note published${n.summary ? `: "${n.summary.slice(0, 55)}"` : ''}`,
      time: n.publishedAt,
    })),
  ]

  feed.sort((a, b) => (b.time?.getTime() ?? 0) - (a.time?.getTime() ?? 0))
  return feed.slice(0, 25)
})

// ── Content & Customization ──────────────────────────────────────────────────

export const getAdminContentData = createServerFn({
  method: 'GET',
  strict: false,
}).handler(async () => {
  await requireAdmin()
  const [assets, swatchList, fontList, templateList] = await Promise.all([
    db
      .select()
      .from(designAssets)
      .orderBy(designAssets.displayOrder, desc(designAssets.createdAt)),
    db
      .select()
      .from(noteSwatches)
      .orderBy(noteSwatches.displayOrder, desc(noteSwatches.createdAt)),
    db
      .select()
      .from(fonts)
      .orderBy(fonts.displayOrder, desc(fonts.createdAt)),
    db
      .select()
      .from(noteTemplates)
      .orderBy(noteTemplates.displayOrder, desc(noteTemplates.createdAt)),
  ])
  return { assets, swatches: swatchList, fonts: fontList, templates: templateList }
})

export const upsertAdminAsset = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      name: string
      type: 'solid_color' | 'texture' | 'abstract' | 'softwash'
      fileUrl?: string | null
      thumbnailUrl?: string | null
      colorHex?: string | null
      isActive: boolean
      displayOrder: number
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, ...fields } = data

    if (fields.type === 'solid_color') {
      fields.fileUrl = null
      fields.thumbnailUrl = null
      if (!fields.colorHex) throw new Error('Solid colors require a colorHex value')
    } else {
      if (!fields.fileUrl) throw new Error('File is required for this asset type')
      fields.thumbnailUrl = fields.fileUrl
    }

    if (id) {
      await db
        .update(designAssets)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(designAssets.id, id))
      return { ok: true }
    }
    await db.insert(designAssets).values(fields)
    return { ok: true }
  })

export const deleteAdminAsset = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(designAssets).where(eq(designAssets.id, id))
    return { ok: true }
  })

export const upsertAdminFont = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      name: string
      familyName: string
      fileUrl: string
      previewUrl?: string | null
      category?: string | null
      isActive: boolean
      displayOrder: number
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, ...fields } = data
    if (id) {
      await db.update(fonts).set({ ...fields, updatedAt: new Date() }).where(eq(fonts.id, id))
      return { ok: true }
    }
    await db.insert(fonts).values(fields)
    return { ok: true }
  })

export const deleteAdminFont = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(fonts).where(eq(fonts.id, id))
    return { ok: true }
  })

export const upsertAdminTemplate = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      name: string
      description?: string | null
      occasion?: string | null
      thumbnailUrl?: string | null
      messageStarter?: string | null
      isActive: boolean
      isFeatured: boolean
      displayOrder: number
      customization: Record<string, unknown>
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, ...fields } = data
    if (id) {
      await db
        .update(noteTemplates)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(noteTemplates.id, id))
      return { ok: true }
    }
    await db.insert(noteTemplates).values(fields)
    return { ok: true }
  })

export const deleteAdminTemplate = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(noteTemplates).where(eq(noteTemplates.id, id))
    return { ok: true }
  })

export const upsertAdminNoteSwatch = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      id?: string
      name: string
      previewUrl?: string | null
      customization: Record<string, unknown>
      isActive: boolean
      displayOrder: number
    }) => data,
  )
  .handler(async ({ data }) => {
    await requireAdmin()
    const { id, ...fields } = data
    if (id) {
      await db
        .update(noteSwatches)
        .set({ ...fields, updatedAt: new Date() })
        .where(eq(noteSwatches.id, id))
      return { ok: true }
    }
    await db.insert(noteSwatches).values(fields)
    return { ok: true }
  })

export const deleteAdminNoteSwatch = createServerFn({ method: 'POST' })
  .inputValidator((id: string) => id)
  .handler(async ({ data: id }) => {
    await requireAdmin()
    await db.delete(noteSwatches).where(eq(noteSwatches.id, id))
    return { ok: true }
  })
