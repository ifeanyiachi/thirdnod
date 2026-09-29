import { registerOutboxHandler } from './outbox'
import { refreshAnalyticsReadModels } from './services/analytics-read-models'

registerOutboxHandler('analytics.refresh_day', async (payload) => {
  const date = typeof payload.date === 'string' ? payload.date : new Date().toISOString().slice(0, 10)
  const workspaceId = typeof payload.workspaceId === 'string' ? payload.workspaceId : undefined

  await refreshAnalyticsReadModels({
    from: date,
    to: date,
    workspaceId,
  })
})
