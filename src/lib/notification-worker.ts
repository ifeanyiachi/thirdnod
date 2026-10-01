import { getApplicationComposition } from '@/modules/composition-root'

/**
 * Notification delivery worker entry point. It drains pending notification
 * intents through the Notifications application and is importable without the web
 * route tree, so it can run from a cron route, a script, or a future dedicated
 * worker process.
 */
export function processNotificationDeliveries(batchSize?: number) {
  return getApplicationComposition().notifications.processDeliveries(batchSize)
}
