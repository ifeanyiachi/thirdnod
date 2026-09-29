/**
 * Provisions all cron jobs on cron-job.org via its REST API.
 *
 * Prereqs (in .env):
 *   CRONJOB_API_KEY   - from cron-job.org -> Settings -> API
 *   CRON_TARGET_URL   - public base URL of the deployment, e.g. https://yourdomain.com
 *                       (falls back to APP_URL if set)
 *   CRON_SECRET       - same value configured on the host; sent as `Authorization: Bearer <secret>`
 *
 * Run:
 *   pnpm exec tsx --env-file=.env scripts/setup-cronjob-org.ts
 *
 * Idempotent: re-running updates jobs that already exist (matched by title) instead
 * of creating duplicates.
 *
 * All source cron routes are GET handlers, so every job uses requestMethod GET (0).
 * Schedules are expressed in UTC to match the previous Vercel cron behavior. Adjust
 * `TIMEZONE` below if you want the time-of-day jobs to run in a local timezone.
 */

const API_BASE = 'https://api.cron-job.org'
const TIMEZONE = 'UTC'

const apiKey = process.env.CRONJOB_API_KEY
const baseUrl = process.env.CRON_TARGET_URL ?? process.env.APP_URL
const cronSecret = process.env.CRON_SECRET

if (!apiKey) throw new Error('CRONJOB_API_KEY is not set')
if (!baseUrl) throw new Error('CRON_TARGET_URL (or APP_URL) is not set')
if (!cronSecret) throw new Error('CRON_SECRET is not set')

const EVERY = -1 // cron-job.org wildcard
const every5 = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]
const every10 = [0, 10, 20, 30, 40, 50]

type Sched = {
  minutes: number[]
  hours: number[]
  mdays: number[]
  months: number[]
  wdays: number[]
}

const s = (o: Partial<Sched>): Sched => ({
  minutes: o.minutes ?? [EVERY],
  hours: o.hours ?? [EVERY],
  mdays: o.mdays ?? [EVERY],
  months: o.months ?? [EVERY],
  wdays: o.wdays ?? [EVERY],
})

// title -> { path, crontab (for reference), schedule }
const JOBS: Array<{ title: string; path: string; crontab: string; schedule: Sched }> = [
  { title: 'process-queue', path: '/api/cron/process-queue', crontab: '*/5 * * * *', schedule: s({ minutes: every5 }) },
  { title: 'stale-orders', path: '/api/cron/stale-orders', crontab: '*/10 * * * *', schedule: s({ minutes: every10 }) },
  { title: 'gift-link-expiry', path: '/api/cron/gift-link-expiry', crontab: '0 * * * *', schedule: s({ minutes: [0] }) },
  { title: 'credit-expiry', path: '/api/cron/credit-expiry', crontab: '15 * * * *', schedule: s({ minutes: [15] }) },
  { title: 'highlight-publish', path: '/api/cron/highlight-publish', crontab: '*/5 * * * *', schedule: s({ minutes: every5 }) },
  { title: 'highlight-unpin', path: '/api/cron/highlight-unpin', crontab: '*/5 * * * *', schedule: s({ minutes: every5 }) },
  { title: 'highlight-budget-reset', path: '/api/cron/highlight-budget-reset', crontab: '0 0 * * *', schedule: s({ minutes: [0], hours: [0] }) },
  { title: 'bonus-budget-reset', path: '/api/cron/bonus-budget-reset', crontab: '30 * * * *', schedule: s({ minutes: [30] }) },
  { title: 'expiry-notifications', path: '/api/cron/expiry-notifications', crontab: '0 9 * * *', schedule: s({ minutes: [0], hours: [9] }) },
  { title: 'milestones', path: '/api/cron/milestones', crontab: '0 8 * * *', schedule: s({ minutes: [0], hours: [8] }) },
  { title: 'manager-nudges', path: '/api/cron/manager-nudges', crontab: '0 10 * * 1', schedule: s({ minutes: [0], hours: [10], wdays: [1] }) },
  { title: 'points', path: '/api/cron/points', crontab: '0 0 * * *', schedule: s({ minutes: [0], hours: [0] }) },
  { title: 'group-nudges', path: '/api/cron/group-nudges', crontab: '0 */6 * * *', schedule: s({ minutes: [0], hours: [0, 6, 12, 18] }) },
  { title: 'streak-reminder', path: '/api/cron/streak-reminder', crontab: '0 14 * * *', schedule: s({ minutes: [0], hours: [14] }) },
  { title: 'award-cycles', path: '/api/cron/award-cycles', crontab: '0 * * * *', schedule: s({ minutes: [0] }) },
  { title: 'engagement-snapshots', path: '/api/cron/engagement-snapshots', crontab: '0 0 * * 0', schedule: s({ minutes: [0], hours: [0], wdays: [0] }) },
  { title: 'analytics-read-models', path: '/api/cron/analytics-read-models', crontab: '30 1 * * *', schedule: s({ minutes: [30], hours: [1] }) },
]

const base = baseUrl.replace(/\/$/, '')

function jobBody(job: (typeof JOBS)[number]) {
  return {
    job: {
      url: `${base}${job.path}`,
      enabled: true,
      title: job.title,
      saveResponses: true,
      requestMethod: 0, // GET
      extendedData: {
        headers: { Authorization: `Bearer ${cronSecret}` },
      },
      schedule: {
        timezone: TIMEZONE,
        expiresAt: 0,
        ...job.schedule,
      },
    },
  }
}

async function api(path: string, init?: RequestInit) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${path} -> ${res.status}: ${text}`)
  return text ? JSON.parse(text) : {}
}

async function listExisting(): Promise<Map<string, number>> {
  const data = (await api('/jobs')) as { jobs?: Array<{ jobId: number; title: string }> }
  const map = new Map<string, number>()
  for (const j of data.jobs ?? []) map.set(j.title, j.jobId)
  return map
}

async function main() {
  console.log(`Target: ${base}`)
  console.log(`Provisioning ${JOBS.length} cron-job.org jobs (timezone: ${TIMEZONE})\n`)

  const existing = await listExisting()
  let created = 0
  let updated = 0

  for (const job of JOBS) {
    const body = jobBody(job)
    const existingId = existing.get(job.title)
    if (existingId) {
      await api(`/jobs/${existingId}`, { method: 'PATCH', body: JSON.stringify(body) })
      updated++
      console.log(`  updated  ${job.title.padEnd(24)} ${job.crontab}`)
    } else {
      const res = (await api('/jobs', { method: 'PUT', body: JSON.stringify(body) })) as { jobId?: number }
      created++
      console.log(`  created  ${job.title.padEnd(24)} ${job.crontab}  (id ${res.jobId})`)
    }
  }

  console.log(`\nDone. ${created} created, ${updated} updated.`)
}

main().catch((err) => {
  console.error('\nFailed:', err instanceof Error ? err.message : err)
  process.exit(1)
})
