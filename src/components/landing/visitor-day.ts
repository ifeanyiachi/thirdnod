import { createIsomorphicFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { weekday } from './use-weekday'

/**
 * The day where the visitor is, from the time zone Vercel looks up for their IP address. Falls back
 * to Lagos, where most visitors are, when the header is missing (local dev, VPS) or not a real zone.
 */
export function weekdayFromHeaders(headers: Headers) {
  try {
    return weekday(headers.get('x-vercel-ip-timezone') || 'Africa/Lagos')
  } catch {
    return weekday('Africa/Lagos')
  }
}

/** For the route loader: the server goes by location, the browser by the device's own clock. */
export const getVisitorDay = createIsomorphicFn()
  .server(() => weekdayFromHeaders(getRequestHeaders()))
  .client(() => weekday())
