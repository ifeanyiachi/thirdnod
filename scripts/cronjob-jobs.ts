/**
 * Single source of truth for the cron jobs provisioned on cron-job.org.
 *
 * `setup-cronjob-org.ts` provisions these jobs; `check-phase0.ts` verifies that
 * this enumeration, the route files under `src/routes/api/cron/`, and the Phase 0
 * cron inventory doc do not drift. Cron scheduling moved off Vercel (see
 * `vercel.crons.disabled.json`), so this list — not `vercel.json` — is canonical.
 */

const EVERY = -1 // cron-job.org wildcard
// Neon's Free plan suspends the database after 5 idle minutes. Anything polled every
// 5 minutes keeps it awake 24/7 (over the 100 CU-hour budget), so jobs run hourly or
// daily and share minute :00. QStash wakes process-queue when queued work is due
// (src/lib/queue-wake.ts); the hourly run and the other sweeps are backups.

export type Sched = {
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

// enabled: false keeps a job provisioned but paused on cron-job.org.
export type CronJob = { title: string; path: string; crontab: string; schedule: Sched; enabled?: false }

// Workspace features aren't live yet, so their jobs stay paused.
const WORKSPACE = { enabled: false } as const

// title -> { path, crontab (for reference/inventory), schedule (cron-job.org shape) }
export const CRON_JOBS: CronJob[] = [
  { title: 'process-queue', path: '/api/cron/process-queue', crontab: '0 * * * *', schedule: s({ minutes: [0] }) },
  { title: 'stale-orders', path: '/api/cron/stale-orders', crontab: '0 * * * *', schedule: s({ minutes: [0] }) },
  { title: 'gift-link-expiry', path: '/api/cron/gift-link-expiry', crontab: '0 * * * *', schedule: s({ minutes: [0] }) },
  { title: 'credit-expiry', path: '/api/cron/credit-expiry', crontab: '0 * * * *', schedule: s({ minutes: [0] }) },
  { title: 'account-cleanup', path: '/api/cron/account-cleanup', crontab: '0 3 * * *', schedule: s({ minutes: [0], hours: [3] }) },
  { title: 'highlight-publish', path: '/api/cron/highlight-publish', crontab: '0 * * * *', schedule: s({ minutes: [0] }), ...WORKSPACE },
  { title: 'highlight-unpin', path: '/api/cron/highlight-unpin', crontab: '0 3 * * *', schedule: s({ minutes: [0], hours: [3] }), ...WORKSPACE },
  { title: 'highlight-budget-reset', path: '/api/cron/highlight-budget-reset', crontab: '0 0 * * *', schedule: s({ minutes: [0], hours: [0] }), ...WORKSPACE },
  { title: 'bonus-budget-reset', path: '/api/cron/bonus-budget-reset', crontab: '0 * * * *', schedule: s({ minutes: [0] }), ...WORKSPACE },
  { title: 'expiry-notifications', path: '/api/cron/expiry-notifications', crontab: '0 9 * * *', schedule: s({ minutes: [0], hours: [9] }) },
  { title: 'milestones', path: '/api/cron/milestones', crontab: '0 8 * * *', schedule: s({ minutes: [0], hours: [8] }), ...WORKSPACE },
  { title: 'manager-nudges', path: '/api/cron/manager-nudges', crontab: '0 10 * * 1', schedule: s({ minutes: [0], hours: [10], wdays: [1] }), ...WORKSPACE },
  { title: 'points', path: '/api/cron/points', crontab: '0 0 * * *', schedule: s({ minutes: [0], hours: [0] }), ...WORKSPACE },
  { title: 'group-nudges', path: '/api/cron/group-nudges', crontab: '0 9 * * *', schedule: s({ minutes: [0], hours: [9] }) },
  { title: 'group-scheduled-sends', path: '/api/cron/group-scheduled-sends', crontab: '0 9 * * *', schedule: s({ minutes: [0], hours: [9] }) },
  { title: 'streak-reminder', path: '/api/cron/streak-reminder', crontab: '0 14 * * *', schedule: s({ minutes: [0], hours: [14] }), ...WORKSPACE },
  { title: 'award-cycles', path: '/api/cron/award-cycles', crontab: '0 * * * *', schedule: s({ minutes: [0] }), ...WORKSPACE },
  { title: 'engagement-snapshots', path: '/api/cron/engagement-snapshots', crontab: '0 0 * * 0', schedule: s({ minutes: [0], hours: [0], wdays: [0] }), ...WORKSPACE },
  { title: 'analytics-read-models', path: '/api/cron/analytics-read-models', crontab: '30 1 * * *', schedule: s({ minutes: [30], hours: [1] }), ...WORKSPACE },
]
