import { DeleteObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3'
import { isOwnMediaUrl } from '../media-url'
import { getR2Client, getR2Bucket, getR2PublicUrl } from '../r2'

export async function storeInR2(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<string> {
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: getR2Bucket(),
      Key: key,
      Body: body,
      ContentType: contentType,
      ContentDisposition: 'inline',
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  )
  return `${getR2PublicUrl()}/${key}`
}

/** Deletes a stored file, given its address. Does nothing for one outside `folder` or not ours. */
export async function deleteFromR2(url: string, folder: string) {
  const start = `${getR2PublicUrl()}/${folder}`
  if (!isOwnMediaUrl(url) || !url.startsWith(start)) return
  await getR2Client().send(new DeleteObjectCommand({ Bucket: getR2Bucket(), Key: decodeURIComponent(url.slice(getR2PublicUrl().length + 1)) }))
}

export async function resizeSquare(
  buffer: Buffer,
  size: number,
): Promise<Buffer> {
  const { default: sharp } = await import('sharp')
  return sharp(buffer)
    .resize({ width: size, height: size, fit: 'cover' })
    .webp({ quality: 90, effort: 4 })
    .toBuffer()
}

export async function optimizeImage(
  buffer: Buffer,
  contentType: string,
): Promise<{ data: Buffer; contentType: string; ext: string }> {
  if (contentType === 'image/gif') {
    return { data: buffer, contentType, ext: '.gif' }
  }

  const { default: sharp } = await import('sharp')
  const image = sharp(buffer)
  const metadata = await image.metadata()

  const maxDimension = 3840
  if (metadata.width && metadata.width > maxDimension) {
    image.resize({ width: maxDimension, withoutEnlargement: true })
  }

  const optimized = await image.webp({ quality: 92, effort: 4 }).toBuffer()

  return { data: optimized, contentType: 'image/webp', ext: '.webp' }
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

export function audioExtension(mimeType: string): string {
  if (mimeType === 'audio/mpeg') return '.mp3'
  if (mimeType === 'audio/wav') return '.wav'
  if (mimeType === 'audio/ogg') return '.ogg'
  if (mimeType === 'audio/mp4') return '.m4a'
  return '.webm'
}

/** `null` is any byte. */
const MAGIC_BYTES: Record<string, { offset: number; bytes: (number | null)[] }[]> = {
  'image/jpeg': [{ offset: 0, bytes: [0xff, 0xd8, 0xff] }],
  'image/png': [{ offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47] }],
  // RIFF, the size, then WEBP: "RIFF" alone could start a file of another kind.
  'image/webp': [{ offset: 0, bytes: [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50] }],
  'image/gif': [
    { offset: 0, bytes: [0x47, 0x49, 0x46, 0x38, 0x37] },
    { offset: 0, bytes: [0x47, 0x49, 0x46, 0x38, 0x39] },
  ],
  'audio/mpeg': [
    { offset: 0, bytes: [0xff, 0xfb] },
    { offset: 0, bytes: [0xff, 0xf3] },
    { offset: 0, bytes: [0xff, 0xf2] },
    { offset: 0, bytes: [0x49, 0x44, 0x33] },
  ],
  'audio/wav': [{ offset: 0, bytes: [0x52, 0x49, 0x46, 0x46] }],
  'audio/ogg': [{ offset: 0, bytes: [0x4f, 0x67, 0x67, 0x53] }],
  'audio/mp4': [{ offset: 4, bytes: [0x66, 0x74, 0x79, 0x70] }],
  'audio/webm': [{ offset: 0, bytes: [0x1a, 0x45, 0xdf, 0xa3] }],
}

function matchesMagicBytes(header: Uint8Array, mime: string): boolean {
  const signatures = MAGIC_BYTES[mime]
  if (!signatures) return true
  return signatures.some((sig) =>
    sig.bytes.every((b, i) => b === null || header[sig.offset + i] === b),
  )
}

export async function validateFile(
  file: File | null,
  allowedTypes: string[],
  maxSizeMB: number,
  typeLabel = 'File',
): Promise<File> {
  if (!file) throw new Error('Missing file')
  const baseType = file.type.split(';')[0].trim()
  if (!allowedTypes.includes(baseType)) {
    throw new Error(`${typeLabel} type not allowed: ${file.type}`)
  }
  if (file.size > maxSizeMB * 1024 * 1024) {
    throw new Error(`File too large (max ${maxSizeMB}MB)`)
  }
  const header = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  if (!matchesMagicBytes(header, baseType)) {
    throw new Error(`${typeLabel} content does not match declared type`)
  }
  return file
}
