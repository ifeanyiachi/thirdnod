import { timingSafeEqual } from 'node:crypto'

export function verifyCronSecret(request: Request): boolean {
  const authHeader = request.headers.get('authorization')
  const cronSecret = process.env.CRON_SECRET
  if (!cronSecret || !authHeader) return false

  const prefix = 'Bearer '
  if (!authHeader.startsWith(prefix)) return false

  const provided = authHeader.slice(prefix.length)
  const a = Buffer.from(cronSecret)
  const b = Buffer.from(provided)
  return a.length === b.length && timingSafeEqual(a, b)
}
