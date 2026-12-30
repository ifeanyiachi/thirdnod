const VERCEL_REQUEST_CONTEXT = Symbol.for('@vercel/request-context')
type VercelRequestContext = { waitUntil?: (promise: Promise<unknown>) => void }

let running = false
let again = false

async function drain() {
  // Imported lazily: outbox-handlers reaches the composition root, which reaches
  // the outbox publisher that calls kickQueue, so a static import would cycle.
  await import('./outbox-handlers')
  const { processOutboxQueue } = await import('./outbox')
  const { processNotificationDeliveries } = await import('./notification-worker')
  await processOutboxQueue()
  // After the outbox, so intents its notification.requested.v1 handler adds go out too.
  await processNotificationDeliveries()
}

/**
 * Lets work outlive the response. Vercel freezes the function once the response is sent
 * unless the work is registered with waitUntil (read from the same global @vercel/functions
 * uses). On the VPS (node-server) the process keeps running, so the promise just finishes.
 */
export function keepAlive(work: Promise<unknown>) {
  const context = (globalThis as Record<symbol, { get?: () => VercelRequestContext } | undefined>)[
    VERCEL_REQUEST_CONTEXT
  ]?.get?.()
  context?.waitUntil?.(work)
}

/**
 * Process queued outbox events and notification deliveries now, without delaying
 * the response, instead of waiting for the next process-queue run (every 15
 * minutes, to fit Neon's Free compute budget). Call it only after the transaction
 * that queued the work has committed. Never throws: process-queue picks up
 * anything left, and its row claims (FOR UPDATE SKIP LOCKED) make overlapping
 * runs safe.
 */
export function kickQueue() {
  if (running) {
    again = true
    return
  }
  running = true
  const work = (async () => {
    try {
      do {
        again = false
        await drain()
      } while (again)
    } catch (error) {
      console.error('[queue.kick]', error)
    } finally {
      running = false
    }
  })()

  keepAlive(work)
}
