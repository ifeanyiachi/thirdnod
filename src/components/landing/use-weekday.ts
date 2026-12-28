import { useSyncExternalStore } from 'react'

/** "Monday". Without a time zone, uses the one on the device it runs on. */
export function weekday(timeZone?: string) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone }).format(new Date())
}

/** Checks again when someone comes back to a tab they left open overnight. */
function subscribe(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange)
  return () => document.removeEventListener('visibilitychange', onChange)
}

/**
 * The visitor's own weekday. The server only knows roughly where they are, so the page arrives with
 * `serverDay` and changes to their device's day once it loads, if the two differ.
 */
export function useWeekday(serverDay: string) {
  return useSyncExternalStore(subscribe, () => weekday(), () => serverDay)
}
