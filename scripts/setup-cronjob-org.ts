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

import { CRON_JOBS, type CronJob } from './cronjob-jobs'

const API_BASE = 'https://api.cron-job.org'
const TIMEZONE = 'UTC'

const apiKey = process.env.CRONJOB_API_KEY
const baseUrl = process.env.CRON_TARGET_URL ?? process.env.APP_URL
const cronSecret = process.env.CRON_SECRET

if (!apiKey) throw new Error('CRONJOB_API_KEY is not set')
if (!baseUrl) throw new Error('CRON_TARGET_URL (or APP_URL) is not set')
if (!cronSecret) throw new Error('CRON_SECRET is not set')

const base = baseUrl.replace(/\/$/, '')

function jobBody(job: CronJob) {
  return {
    job: {
      url: `${base}${job.path}`,
      enabled: job.enabled ?? true,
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

async function api(path: string, init?: RequestInit, attempt = 1): Promise<unknown> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })
  // cron-job.org rate-limits job creation; back off and retry instead of failing mid-run.
  if (res.status === 429 && attempt < 6) {
    await new Promise((resolve) => setTimeout(resolve, 15_000 * attempt))
    return api(path, init, attempt + 1)
  }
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
  console.log(`Provisioning ${CRON_JOBS.length} cron-job.org jobs (timezone: ${TIMEZONE})\n`)

  const existing = await listExisting()
  let created = 0
  let updated = 0

  for (const job of CRON_JOBS) {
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
