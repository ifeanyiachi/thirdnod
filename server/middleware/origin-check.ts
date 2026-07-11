import { defineEventHandler, getRequestURL, getRequestHeader, send, setResponseStatus } from 'nitro/h3'

const EXEMPT_PATHS = ['/api/webhooks/']

export default defineEventHandler((event) => {
  if (event.method !== 'POST' && event.method !== 'PUT' && event.method !== 'DELETE') return

  const url = getRequestURL(event)
  if (EXEMPT_PATHS.some((p) => url.pathname.startsWith(p))) return

  const origin = getRequestHeader(event, 'origin')
  if (!origin) return

  const expected = `${url.protocol}//${url.host}`
  if (origin !== expected) {
    setResponseStatus(event, 403)
    return send(event, 'Forbidden')
  }
})
