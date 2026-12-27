import { createFileRoute } from '@tanstack/react-router'
import { auth } from '@/lib/auth'
import { rateLimitByIp } from '@/lib/rate-limit'

async function checkAuthRateLimit(request: Request): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname

  if (path.includes('/sign-in') || path.includes('/sign-up')) {
    const { ok } = await rateLimitByIp(request, { name: 'auth:sign-in', limit: 10, windowMs: 60_000 })
    if (!ok) return new Response('Too many attempts. Please try again later.', { status: 429 })
  }

  // Each sign-up emails whatever address it was given.
  if (path.includes('/sign-up')) {
    const { ok } = await rateLimitByIp(request, { name: 'auth:sign-up', limit: 30, windowMs: 60 * 60_000 })
    if (!ok) return new Response('Too many attempts. Please try again later.', { status: 429 })
  }

  if (path.includes('/request-password-reset') || path.includes('/reset-password')) {
    const { ok } = await rateLimitByIp(request, { name: 'auth:password-reset', limit: 5, windowMs: 300_000 })
    if (!ok) return new Response('Too many attempts. Please try again later.', { status: 429 })
  }

  if (path.includes('/send-verification-email')) {
    const { ok } = await rateLimitByIp(request, { name: 'auth:verify-email', limit: 3, windowMs: 300_000 })
    if (!ok) return new Response('Too many attempts. Please try again later.', { status: 429 })
  }

  return null
}

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: async ({ request }: { request: Request }) => {
        return await auth.handler(request)
      },
      POST: async ({ request }: { request: Request }) => {
        const limited = await checkAuthRateLimit(request)
        if (limited) return limited
        return await auth.handler(request)
      },
    },
  },
})
