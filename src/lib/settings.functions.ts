import { createServerFn } from '@tanstack/react-start'
import { eq, and, ne } from 'drizzle-orm'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { ensureSession } from './auth.functions'
import { db } from './db'
import {
  users,
  accounts,
  userProfileSettings,
  notificationPreferences,
} from './db/schema'
import { optimizeImage, sanitizeFilename, replaceExtension } from './upload.functions'
import { getR2Client, getR2Bucket, getR2PublicUrl } from './r2'

const NOTIFICATION_EVENTS = [
  'note_received',
  'reaction',
  'response',
  'group_invite',
  'group_published',
  'schedule_sent',
  'delivery_update',
  'gift_delivered',
  'win_reaction',
] as const

type NotificationEvent = (typeof NOTIFICATION_EVENTS)[number]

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
          .where(eq(accounts.userId, userId)),
      ])

    const profile = profileRows[0]!
    const privacy = privacyRows[0] ?? {
      profileVisibility: 'public' as const,
      receivedNotesVisibility: 'public' as const,
      sentNotesVisibility: 'public' as const,
      winsVisibility: 'public' as const,
      sendMeNoteEnabled: true,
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

export const updateProfile = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: { displayName?: string; username?: string; bio?: string }) => data,
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    if (data.username) {
      const normalized = data.username.toLowerCase().trim()
      if (!/^[a-z0-9_.-]+$/.test(normalized)) {
        throw new Error('Username can only contain letters, numbers, dots, hyphens, and underscores')
      }
      if (normalized.length < 3) {
        throw new Error('Username must be at least 3 characters')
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

    await db.update(users).set(updates).where(eq(users.id, userId))

    return { ok: true }
  })

export const checkUsernameAvailability = createServerFn({ method: 'GET' })
  .inputValidator((data: { username: string }) => data)
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const normalized = data.username.toLowerCase().trim()
    if (normalized.length < 3 || !/^[a-z0-9_.-]+$/.test(normalized)) {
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

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
]
const MAX_AVATAR_MB = 5

export const uploadProfileImage = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()

    const file = formData.get('file') as File | null
    if (!file) throw new Error('Missing file')
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new Error(`File type not allowed: ${file.type}`)
    }
    if (file.size > MAX_AVATAR_MB * 1024 * 1024) {
      throw new Error(`File too large (max ${MAX_AVATAR_MB}MB)`)
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer())

    const resized = await sharp(rawBuffer)
      .resize({ width: 512, height: 512, fit: 'cover' })
      .webp({ quality: 90, effort: 4 })
      .toBuffer()

    const baseName = sanitizeFilename(
      replaceExtension(file.name, '.webp'),
    )
    const key = `avatars/${Date.now()}-${baseName}`

    await getR2Client().send(
      new PutObjectCommand({
        Bucket: getR2Bucket(),
        Key: key,
        Body: resized,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    )

    const publicUrl = `${getR2PublicUrl()}/${key}`

    await db
      .update(users)
      .set({ image: publicUrl, updatedAt: new Date() })
      .where(eq(users.id, session.user.id))

    return { publicUrl }
  })

type PrivacyField =
  | 'profileVisibility'
  | 'receivedNotesVisibility'
  | 'sentNotesVisibility'
  | 'winsVisibility'
  | 'sendMeNoteEnabled'

export const updatePrivacySetting = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: { field: PrivacyField; value: string | boolean }) => data,
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    const validFields: PrivacyField[] = [
      'profileVisibility',
      'receivedNotesVisibility',
      'sentNotesVisibility',
      'winsVisibility',
      'sendMeNoteEnabled',
    ]
    if (!validFields.includes(data.field)) throw new Error('Invalid field')

    const [existing] = await db
      .select({ id: userProfileSettings.id })
      .from(userProfileSettings)
      .where(eq(userProfileSettings.userId, userId))
      .limit(1)

    if (existing) {
      await db
        .update(userProfileSettings)
        .set({ [data.field]: data.value, updatedAt: new Date() })
        .where(eq(userProfileSettings.userId, userId))
    } else {
      await db.insert(userProfileSettings).values({
        userId,
        [data.field]: data.value,
      })
    }

    return { ok: true }
  })

export const updateNotificationPreference = createServerFn({ method: 'POST' })
  .inputValidator(
    (data: {
      eventType: string
      channel: 'inApp' | 'email'
      enabled: boolean
    }) => data,
  )
  .handler(async ({ data }) => {
    const session = await ensureSession()
    const userId = session.user.id

    if (!NOTIFICATION_EVENTS.includes(data.eventType as NotificationEvent)) {
      throw new Error('Invalid event type')
    }

    const columnName =
      data.channel === 'inApp' ? 'inAppEnabled' : 'emailEnabled'

    const [existing] = await db
      .select({ id: notificationPreferences.id })
      .from(notificationPreferences)
      .where(
        and(
          eq(notificationPreferences.userId, userId),
          eq(
            notificationPreferences.eventType,
            data.eventType as NotificationEvent,
          ),
        ),
      )
      .limit(1)

    if (existing) {
      await db
        .update(notificationPreferences)
        .set({ [columnName]: data.enabled, updatedAt: new Date() })
        .where(eq(notificationPreferences.id, existing.id))
    } else {
      await db.insert(notificationPreferences).values({
        userId,
        eventType: data.eventType as NotificationEvent,
        [columnName]: data.enabled,
      })
    }

    return { ok: true }
  })

export const deleteAccount = createServerFn({ method: 'POST' })
  .inputValidator((data: { confirmation: string }) => data)
  .handler(async ({ data }) => {
    if (data.confirmation !== 'DELETE') {
      throw new Error('Type DELETE to confirm')
    }
    const session = await ensureSession()

    await db
      .update(users)
      .set({
        deletedAt: new Date(),
        status: 'banned',
        updatedAt: new Date(),
      })
      .where(eq(users.id, session.user.id))

    return { ok: true }
  })
