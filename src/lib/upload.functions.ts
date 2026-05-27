import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { PutObjectCommand } from '@aws-sdk/client-s3'
import { eq } from 'drizzle-orm'
import sharp from 'sharp'
import { auth } from './auth'
import { db } from './db'
import { users } from './db/schema'
import { getR2Client, getR2Bucket, getR2PublicUrl } from './r2'

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']
const MAX_SIZE_MB = 10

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
}

export function sanitizeFilename(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9.\-_]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 100)
}

export function replaceExtension(filename: string, ext: string): string {
  return filename.replace(/\.[^.]+$/, ext)
}

export async function optimizeImage(
  buffer: Buffer,
  contentType: string,
): Promise<{ data: Buffer; contentType: string; ext: string }> {
  if (contentType === 'image/svg+xml' || contentType === 'image/gif') {
    return { data: buffer, contentType, ext: contentType === 'image/gif' ? '.gif' : '.svg' }
  }

  const image = sharp(buffer)
  const metadata = await image.metadata()

  const maxDimension = 3840
  if (metadata.width && metadata.width > maxDimension) {
    image.resize({ width: maxDimension, withoutEnlargement: true })
  }

  const optimized = await image.webp({ quality: 92, effort: 4 }).toBuffer()

  return { data: optimized, contentType: 'image/webp', ext: '.webp' }
}

export const uploadImage = createServerFn({ method: 'POST' })
  .inputValidator((formData: FormData) => formData)
  .handler(async ({ data: formData }) => {
    await requireAdmin()

    const file = formData.get('file') as File | null
    const folder = formData.get('folder') as string | null

    if (!file || !folder) throw new Error('Missing file or folder')
    if (!ALLOWED_TYPES.includes(file.type)) {
      throw new Error(`File type not allowed: ${file.type}`)
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      throw new Error(`File too large (max ${MAX_SIZE_MB}MB)`)
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer())
    const { data, contentType, ext } = await optimizeImage(rawBuffer, file.type)

    const baseName = sanitizeFilename(replaceExtension(file.name, ext))
    const key = `${folder}/${Date.now()}-${baseName}`

    await getR2Client().send(
      new PutObjectCommand({
        Bucket: getR2Bucket(),
        Key: key,
        Body: data,
        ContentType: contentType,
        CacheControl: 'public, max-age=31536000, immutable',
      }),
    )

    return { publicUrl: `${getR2PublicUrl()}/${key}` }
  })
