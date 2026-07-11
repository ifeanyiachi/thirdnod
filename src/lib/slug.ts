import { randomBytes } from 'node:crypto'

export function generateSlug(text: string): string {
  const stripped = text.replace(/<[^>]*>/g, '').trim()

  let base = stripped
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')

  if (!base) base = 'nod'

  const words = base.split('-').slice(0, 6)
  base = words.join('-').slice(0, 60).replace(/-$/, '')

  const suffix = randomBytes(3).toString('base64url').slice(0, 4).toLowerCase()

  return `${base}-${suffix}`
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_RE.test(value)
}
