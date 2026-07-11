import { createServerFn } from '@tanstack/react-start'
import { eq, and } from 'drizzle-orm'
import { ensureSession, getSession } from './auth.functions'
import { ALLOWED_CONTRIBUTION_IMAGE_TYPES, ALLOWED_AUDIO_TYPES, MAX_IMAGE_SIZE_MB, MAX_AUDIO_SIZE_MB } from './constants'
import { db } from './db'
import { groupNods } from './db/schema'
import { storeInR2, resizeSquare, optimizeImage, sanitizeFilename, replaceExtension, audioExtension, validateFile } from './services/storage'
import { rateLimit } from './rate-limit'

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
    const { ok } = rateLimit({ name: 'upload', key: session?.user?.id ?? 'anon', limit: 20, windowMs: 300_000 })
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
    const { ok } = rateLimit({ name: 'upload', key: session?.user?.id ?? 'anon', limit: 20, windowMs: 300_000 })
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
    const { ok } = rateLimit({ name: 'upload', key: session.user.id, limit: 20, windowMs: 300_000 })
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
