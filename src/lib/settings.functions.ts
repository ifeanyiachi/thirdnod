import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { eq, and, ne } from 'drizzle-orm'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  users,
  accounts,
  sessions,
  userProfileSettings,
  notificationPreferences,
} from './db/schema'
import { ALLOWED_AVATAR_TYPES, MAX_AVATAR_SIZE_MB } from './constants'
import { sanitizeFilename, replaceExtension, resizeSquare, storeInR2, validateFile } from './services/storage'
import { rateLimit } from './rate-limit'
import { enqueueCacheInvalidation } from './cache-events'
import { kickQueue } from './queue-kick'

const NOTIFICATION_EVENTS = [
  'nod_received',
  'reaction',
  'response',
  'group_invite',
  'group_published',
  'schedule_sent',
  'delivery_update',
  'gift_delivered',
  'win_reaction',
  'recognition_received',
  'points_received',
  'points_voted',
  'nomination_feedback_shared',
] as const

export const getSettingsData = createServerFn({ method: 'GET' }).handler(
  async () => {
    const session = await ensureSession()
    const userId = session.user.id

    const [profileRows, privacyRows, notifRows, accountRows] =
      await Promise.all([
        db
          .select({
            displayName: users.displayName,
            username: users.username,
            bio: users.bio,
            email: users.email,
            image: users.image,
            countryCode: users.countryCode,
            whatsappNumber: users.whatsappNumber,
            shippingAddress: users.shippingAddress,
          })
          .from(users)
          .where(eq(users.id, userId))
          .limit(1),
        db
          .select()
          .from(userProfileSettings)
          .where(eq(userProfileSettings.userId, userId))
          .limit(1),
        db
          .select({
            eventType: notificationPreferences.eventType,
            inAppEnabled: notificationPreferences.inAppEnabled,
            emailEnabled: notificationPreferences.emailEnabled,
          })
          .from(notificationPreferences)
          .where(eq(notificationPreferences.userId, userId)),
        db
          .select({
            providerId: accounts.providerId,
            accountId: accounts.accountId,
          })
          .from(accounts)
          .where(eq(accounts.userId, userId))
          .catch(() => [] as { providerId: string; accountId: string }[]),
      ])

    const profile = profileRows[0]!
    const privacy = privacyRows[0] ?? {
      profileVisibility: 'public' as const,
      receivedNodsVisibility: 'public' as const,
      sentNodsVisibility: 'public' as const,
      winsVisibility: 'public' as const,
      sendMeNodEnabled: true,
      wishlistEnabled: false,
    }

    const notifMap = new Map(
      notifRows.map((n) => [n.eventType, n]),
    )
    const notifications = NOTIFICATION_EVENTS.map((eventType) => {
      const existing = notifMap.get(eventType)
      return {
        eventType,
        inAppEnabled: existing?.inAppEnabled ?? true,
        emailEnabled: existing?.emailEnabled ?? true,
      }
    })

    const connectedAccounts = accountRows.filter(
      (a) => a.providerId !== 'credential',
    )

    return { profile, privacy, notifications, connectedAccounts }
  },
)

const shippingAddressSchema = z.object({
  street: z.string().min(1).max(500),
  state: z.string().min(1).max(100),
  country: z.string().min(1).max(100),
})

const updateProfileSchema = z.object({
  displayName: z.string().max(100).optional(),
  username: z.string().max(50).optional(),
  bio: z.string().max(500).optional(),
  whatsappNumber: z.string().max(50).optional(),
  shippingAddress: shippingAddressSchema.optional(),
})

export const updateProfile = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updateProfileSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    if (data.username) {
      const normalized = data.username.toLowerCase().trim()
      if (!/^[a-z0-9_.-]+$/.test(normalized)) {
        throw new Error('Username can only contain letters, numbers, dots, hyphens, and underscores')
      }
      if (normalized.length < 4) {
        throw new Error('Username must be at least 4 characters')
      }
      const [existing] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.username, normalized), ne(users.id, userId)))
        .limit(1)
      if (existing) throw new Error('Username already taken')
      data.username = normalized
    }

    const updates: Record<string, unknown> = { updatedAt: new Date() }
    if (data.displayName !== undefined)
      updates.displayName = data.displayName.trim().slice(0, 100)
    if (data.username !== undefined) updates.username = data.username
    if (data.bio !== undefined) updates.bio = data.bio.trim()
    if (data.whatsappNumber !== undefined)
      updates.whatsappNumber = data.whatsappNumber.trim() || null
    if (data.shippingAddress !== undefined) updates.shippingAddress = data.shippingAddress

    await db.transaction(async (tx) => {
      await tx.update(users).set(updates).where(eq(users.id, userId))
      await enqueueCacheInvalidation({
        namespace: 'public_profile',
        key: userId,
        reason: 'profile.updated',
        aggregateType: 'user',
        aggregateId: userId,
      }, tx)
    })
    kickQueue()

    return { ok: true }
  })

const checkUsernameSchema = z.object({
  username: z.string().max(50),
})

export const checkUsernameAvailability = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => checkUsernameSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const normalized = data.username.toLowerCase().trim()
    if (normalized.length < 4 || !/^[a-z0-9_.-]+$/.test(normalized)) {
      return { available: false }
    }
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        and(eq(users.username, normalized), ne(users.id, session.user.id)),
      )
      .limit(1)
    return { available: !existing }
  })


export const uploadProfileImage = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()

    const { ok } = await rateLimit({ name: 'upload', key: session.user.id, limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const file = await validateFile(formData.get('file') as File | null, ALLOWED_AVATAR_TYPES, MAX_AVATAR_SIZE_MB)

    const rawBuffer = Buffer.from(await file.arrayBuffer())
    const resized = await resizeSquare(rawBuffer, 512)

    const baseName = sanitizeFilename(replaceExtension(file.name, '.webp'))
    const key = `avatars/${crypto.randomUUID()}-${baseName}`
    const publicUrl = await storeInR2(key, resized, 'image/webp')

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ image: publicUrl, updatedAt: new Date() })
        .where(eq(users.id, session.user.id))
      await enqueueCacheInvalidation({
        namespace: 'public_profile',
        key: session.user.id,
        reason: 'profile.image.updated',
        aggregateType: 'user',
        aggregateId: session.user.id,
      }, tx)
    })
    kickQueue()

    return { publicUrl }
  })


const updatePrivacySettingSchema = z.discriminatedUnion('field', [
  z.object({ field: z.literal('profileVisibility'), value: z.enum(['public', 'private']) }),
  z.object({ field: z.literal('receivedNodsVisibility'), value: z.enum(['public', 'private']) }),
  z.object({ field: z.literal('sentNodsVisibility'), value: z.enum(['public', 'private']) }),
  z.object({ field: z.literal('winsVisibility'), value: z.enum(['public', 'private']) }),
  z.object({ field: z.literal('sendMeNodEnabled'), value: z.boolean() }),
  z.object({ field: z.literal('wishlistEnabled'), value: z.boolean() }),
])

export const updatePrivacySetting = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => updatePrivacySettingSchema.parse(data))
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    await db.transaction(async (tx) => {
      await tx
        .insert(userProfileSettings)
        .values({ userId, [data.field]: data.value })
        .onConflictDoUpdate({
          target: userProfileSettings.userId,
          set: { [data.field]: data.value, updatedAt: new Date() },
        })
      await enqueueCacheInvalidation({
        namespace: 'public_profile',
        key: userId,
        reason: `profile.${data.field}.updated`,
        aggregateType: 'user',
        aggregateId: userId,
      }, tx)
    })
    kickQueue()

    return { ok: true }
  })

const updateNotificationPreferenceSchema = z.object({
  eventType: z.enum(NOTIFICATION_EVENTS),
  channel: z.enum(['inApp', 'email']),
  enabled: z.boolean(),
})

export const updateNotificationPreference = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) =>
    updateNotificationPreferenceSchema.parse(data),
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const columnName =
      data.channel === 'inApp' ? 'inAppEnabled' : 'emailEnabled'

    await db
      .insert(notificationPreferences)
      .values({
        userId,
        eventType: data.eventType,
        [columnName]: data.enabled,
      })
      .onConflictDoUpdate({
        target: [notificationPreferences.userId, notificationPreferences.eventType],
        set: { [columnName]: data.enabled, updatedAt: new Date() },
      })

    return { ok: true }
  })

const deleteAccountSchema = z.object({
  confirmation: z.literal('DELETE'),
})

export const deleteAccount = createServerFn({ method: 'POST' })
  .inputValidator((data: unknown) => deleteAccountSchema.parse(data))
  .handler(async ({ data: _data }) => {
    const session = await ensureSession()

    await db
      .update(users)
      .set({
        deletedAt: new Date(),
        status: 'banned',
        updatedAt: new Date(),
      })
      .where(eq(users.id, session.user.id))

    await db.delete(sessions).where(eq(sessions.userId, session.user.id))

    return { ok: true }
  })
