import { defineEventHandler, getRequestURL, getRequestHeader } from 'nitro/h3'

const EXEMPT_PATHS = ['/api/webhooks/']

export default defineEventHandler((event) => {
  if (event.method !== 'POST' && event.method !== 'PUT' && event.method !== 'DELETE') return

  // Behind a reverse proxy (VPS) the app sees the proxy's host; the forwarded
  // host is what the browser used. x-forwarded-proto is trusted by default.
  const url = getRequestURL(event, { xForwardedHost: true })
  if (EXEMPT_PATHS.some((p) => url.pathname.startsWith(p))) return

  const origin = getRequestHeader(event, 'origin')
  if (!origin) return

  const expected = `${url.protocol}//${url.host}`
  // h3 v2: returning a Response from middleware ends the request.
  if (origin !== expected) return new Response('Forbidden', { status: 403 })
})
