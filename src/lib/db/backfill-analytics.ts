/**
 * One-time backfill for Phase 4 analytics read models.
 * Run with: pnpm tsx --env-file=.env src/lib/db/backfill-analytics.ts
 */
import {
  getAnalyticsReadModelRange,
  refreshAnalyticsReadModels,
} from '../services/analytics-read-models'

async function backfill() {
  const range = await getAnalyticsReadModelRange()
  console.log(`Backfilling analytics read models: ${range.from} → ${range.to}`)
  await refreshAnalyticsReadModels(range)
  console.log('Analytics read-model backfill complete.')
}

backfill().catch((error) => {
  console.error('Analytics read-model backfill failed:', error)
  process.exitCode = 1
})
