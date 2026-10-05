import { createServerFn } from '@tanstack/react-start'
import { eq, and } from 'drizzle-orm'
import { ensureSession, getSession } from './auth.functions'
import { ALLOWED_CONTRIBUTION_IMAGE_TYPES, ALLOWED_AUDIO_TYPES, MAX_IMAGE_SIZE_MB, MAX_AUDIO_SIZE_MB } from './constants'
import { db } from './db'
import { groupNods } from './db/schema'
import { storeInR2, resizeSquare, optimizeImage, sanitizeFilename, replaceExtension, audioExtension, validateFile } from './services/storage'
import { rateLimit } from './rate-limit'
import { requireWorkspaceMember } from './workspace-auth'

export { storeInR2, resizeSquare, optimizeImage, sanitizeFilename, replaceExtension }

const MAX_CONCURRENT_UPLOADS = 3
let activeUploads = 0
const uploadQueue: Array<() => void> = []

function acquireUploadSlot(): Promise<void> {
  if (activeUploads < MAX_CONCURRENT_UPLOADS) {
    activeUploads++
    return Promise.resolve()
  }
  return new Promise((resolve) => uploadQueue.push(resolve))
}

function releaseUploadSlot() {
  const next = uploadQueue.shift()
  if (next) {
    next()
  } else {
    activeUploads--
  }
}

async function ensureContributionAccess(formData: FormData) {
  const session = await getSession()
  if (session) return

  const inviteCode = formData.get('inviteCode') as string | null
  if (!inviteCode) throw new Error('Unauthorized')

  const [group] = await db
    .select({ id: groupNods.id })
    .from(groupNods)
    .where(
      and(
        eq(groupNods.inviteCode, inviteCode),
        eq(groupNods.isOpen, true),
      ),
    )
    .limit(1)

  if (!group) throw new Error('Unauthorized')
}

export const uploadContributionPhoto = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    await ensureContributionAccess(formData)
    const session = await getSession()
    const { ok } = await rateLimit({ name: 'upload', key: session?.user?.id ?? 'anon', limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const rawFile = formData.get('file') as File | null
    const file = await validateFile(rawFile, ALLOWED_CONTRIBUTION_IMAGE_TYPES, MAX_IMAGE_SIZE_MB)

    await acquireUploadSlot()
    try {
      const rawBuffer = Buffer.from(await file.arrayBuffer())
      const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

      const baseName = sanitizeFilename(replaceExtension(file.name, ext))
      const key = `contribution-photos/${crypto.randomUUID()}-${baseName}`
      const publicUrl = await storeInR2(key, data, contentType)

      return { publicUrl }
    } finally {
      releaseUploadSlot()
    }
  })

export const uploadContributionAudio = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    await ensureContributionAccess(formData)
    const session = await getSession()
    const { ok } = await rateLimit({ name: 'upload', key: session?.user?.id ?? 'anon', limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const rawFile = formData.get('file') as File | null
    const file = await validateFile(rawFile, ALLOWED_AUDIO_TYPES, MAX_AUDIO_SIZE_MB, 'Audio')

    const buffer = Buffer.from(await file.arrayBuffer())
    const ext = audioExtension(file.type)
    const baseName = sanitizeFilename(replaceExtension(file.name || 'recording.webm', ext))
    const key = `contribution-audio/${crypto.randomUUID()}-${baseName}`
    const publicUrl = await storeInR2(key, buffer, file.type)

    return { publicUrl }
  })

export const uploadNodAudio = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()
    const { ok } = await rateLimit({ name: 'upload', key: session.user.id, limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const rawFile = formData.get('file') as File | null
    const file = await validateFile(rawFile, ALLOWED_AUDIO_TYPES, MAX_AUDIO_SIZE_MB, 'Audio')

    const buffer = Buffer.from(await file.arrayBuffer())
    const ext = audioExtension(file.type)
    const baseName = sanitizeFilename(replaceExtension(file.name || 'recording.webm', ext))
    const key = `nod-audio/${crypto.randomUUID()}-${baseName}`
    const publicUrl = await storeInR2(key, buffer, file.type)

    return { publicUrl }
  })

export const uploadMilestoneAudio = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()
    const { ok } = await rateLimit({ name: 'upload', key: session.user.id, limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const rawFile = formData.get('file') as File | null
    const file = await validateFile(rawFile, ALLOWED_AUDIO_TYPES, MAX_AUDIO_SIZE_MB, 'Audio')

    const buffer = Buffer.from(await file.arrayBuffer())
    const ext = audioExtension(file.type)
    const baseName = sanitizeFilename(replaceExtension(file.name || 'recording.webm', ext))
    const key = `milestone-audio/${crypto.randomUUID()}-${baseName}`
    const publicUrl = await storeInR2(key, buffer, file.type)

    return { publicUrl }
  })

export const uploadWishlistItemImage = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()
    const { ok } = await rateLimit({ name: 'upload', key: session.user.id, limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const rawFile = formData.get('file') as File | null
    const file = await validateFile(rawFile, ALLOWED_CONTRIBUTION_IMAGE_TYPES, MAX_IMAGE_SIZE_MB)

    await acquireUploadSlot()
    try {
      const rawBuffer = Buffer.from(await file.arrayBuffer())
      const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

      const baseName = sanitizeFilename(replaceExtension(file.name, ext))
      const key = `wishlist-images/${crypto.randomUUID()}-${baseName}`
      const publicUrl = await storeInR2(key, data, contentType)

      return { publicUrl }
    } finally {
      releaseUploadSlot()
    }
  })

export const uploadCustomGiftImage = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()
    const { ok } = await rateLimit({ name: 'upload', key: session.user.id, limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const rawFile = formData.get('file') as File | null
    const file = await validateFile(rawFile, ALLOWED_CONTRIBUTION_IMAGE_TYPES, MAX_IMAGE_SIZE_MB)

    await acquireUploadSlot()
    try {
      const rawBuffer = Buffer.from(await file.arrayBuffer())
      const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

      const baseName = sanitizeFilename(replaceExtension(file.name, ext))
      const key = `custom-gift-images/${crypto.randomUUID()}-${baseName}`
      const publicUrl = await storeInR2(key, data, contentType)

      return { publicUrl }
    } finally {
      releaseUploadSlot()
    }
  })


/** A group card's cover photo (Phase 2 covers). Stored under group-covers/ so the server can check it. */
export const uploadGroupCoverPhoto = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()
    const { ok } = await rateLimit({ name: 'upload', key: session.user.id, limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const rawFile = formData.get('file') as File | null
    const file = await validateFile(rawFile, ALLOWED_CONTRIBUTION_IMAGE_TYPES, MAX_IMAGE_SIZE_MB)

    await acquireUploadSlot()
    try {
      const rawBuffer = Buffer.from(await file.arrayBuffer())
      const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

      const baseName = sanitizeFilename(replaceExtension(file.name, ext))
      const key = `group-covers/${crypto.randomUUID()}-${baseName}`
      const publicUrl = await storeInR2(key, data, contentType)

      return { publicUrl }
    } finally {
      releaseUploadSlot()
    }
  })

export const uploadAwardImage = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()
    const { ok } = await rateLimit({ name: 'upload', key: session.user.id, limit: 20, windowMs: 300_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const rawFile = formData.get('file') as File | null
    const file = await validateFile(rawFile, ALLOWED_CONTRIBUTION_IMAGE_TYPES, MAX_IMAGE_SIZE_MB)

    await acquireUploadSlot()
    try {
      const rawBuffer = Buffer.from(await file.arrayBuffer())
      const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

      const baseName = sanitizeFilename(replaceExtension(file.name, ext))
      const key = `award-images/${crypto.randomUUID()}-${baseName}`
      const publicUrl = await storeInR2(key, data, contentType)

      return { publicUrl }
    } finally {
      releaseUploadSlot()
    }
  })

const ALLOWED_FEED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
const ALLOWED_FEED_GIF_TYPES = ['image/gif'] as const
const MAX_FEED_IMAGE_SIZE_MB = 5
const MAX_FEED_GIF_SIZE_MB = 10

export const uploadFeedMedia = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    const session = await ensureSession()
    const { ok } = await rateLimit({ name: 'feed-media-upload', key: session.user.id, limit: 10, windowMs: 86_400_000 })
    if (!ok) throw new Error('Upload rate limit exceeded. Please try again later.')

    const slug = formData.get('slug') as string | null
    if (!slug) throw new Error('Missing workspace slug')
    const { workspace } = await requireWorkspaceMember(slug)

    const rawFile = formData.get('file') as File | null
    if (!rawFile) throw new Error('Missing file')

    const baseType = rawFile.type.split(';')[0].trim()
    const isGif = baseType === 'image/gif'

    const file = isGif
      ? await validateFile(rawFile, [...ALLOWED_FEED_GIF_TYPES], MAX_FEED_GIF_SIZE_MB)
      : await validateFile(rawFile, [...ALLOWED_FEED_IMAGE_TYPES], MAX_FEED_IMAGE_SIZE_MB)

    await acquireUploadSlot()
    try {
      const rawBuffer = Buffer.from(await file.arrayBuffer())
      const { default: sharp } = await import('sharp')

      const metadata = await sharp(rawBuffer).metadata()

      const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

      const key = `feed-media/${workspace.id}/${crypto.randomUUID()}${ext}`
      const publicUrl = await storeInR2(key, data, contentType)

      return {
        publicUrl,
        mediaType: isGif ? 'gif' as const : 'image' as const,
        width: metadata.width ?? null,
        height: metadata.height ?? null,
      }
    } finally {
      releaseUploadSlot()
    }
  })
