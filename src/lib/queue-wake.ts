import { Client, Receiver } from '@upstash/qstash'

const PROCESS_QUEUE_PATH = '/api/cron/process-queue'
// QStash's Free plan holds a message for at most 7 days. Work due later waits
// for the hourly process-queue backup run instead.
const MAX_DELAY_MS = 7 * 24 * 60 * 60 * 1000 - 60_000

/** The URL QStash calls; the signature check compares against this exact string. */
function processQueueUrl(appUrl: string) {
  return `${appUrl.replace(/\/$/, '')}${PROCESS_QUEUE_PATH}`
}

/**
 * Ask QStash to call process-queue when queued work is due, so the Neon compute
 * wakes only when something needs running (instead of a frequent cron keeping
 * it awake). Does nothing without QStash configured or when the app runs
 * locally, where QStash can't reach it. Never throws: the hourly process-queue
 * cron is the backup.
 */
export async function bookQueueWake(key: string, runAt: Date) {
  const { QSTASH_TOKEN: token, QSTASH_URL: baseUrl, APP_URL: appUrl } = process.env
  if (!token || !appUrl) return
  if (['localhost', '127.0.0.1'].includes(new URL(appUrl).hostname)) return
  if (runAt.getTime() - Date.now() > MAX_DELAY_MS) return

  try {
    await new Client({ token, baseUrl }).publish({
      url: processQueueUrl(appUrl),
      method: 'GET',
      // A couple of seconds late, so the work is due by the time it runs.
      notBefore: Math.ceil(runAt.getTime() / 1000) + 2,
      deduplicationId: key,
    })
  } catch (error) {
    console.error('[queue.wake]', key, error)
  }
}

/** True for a request QStash signed for the process-queue URL. */
export async function verifyQueueWakeRequest(request: Request): Promise<boolean> {
  const {
    QSTASH_CURRENT_SIGNING_KEY: currentSigningKey,
    QSTASH_NEXT_SIGNING_KEY: nextSigningKey,
    APP_URL: appUrl,
  } = process.env
  const signature = request.headers.get('upstash-signature')
  if (!signature || !currentSigningKey || !nextSigningKey || !appUrl) return false

  try {
    // verify resolves true or throws.
    return await new Receiver({ currentSigningKey, nextSigningKey }).verify({
      signature,
      body: await request.clone().text(),
      url: processQueueUrl(appUrl),
    })
  } catch {
    return false
  }
}
