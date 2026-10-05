import { describe, expect, it, vi } from 'vitest'
import { reconcileTotals } from './reconciliation'
import { createAnalyticsApplication } from '../application/analytics-application'
import type { AnalyticsSourcePort, AnalyticsWritePort } from '../application/contracts'

describe('reconcileTotals', () => {
  it('reports ok when source and read model agree', () => {
    const report = reconcileTotals(
      { nodsPublished: 10, reactions: 4, pointsGiven: 100 },
      { nodsPublished: 10, reactions: 4, pointsGiven: 100 },
    )
    expect(report).toEqual({ ok: true, checked: 3, mismatches: [] })
  })

  it('flags each metric that drifts, with a signed delta', () => {
    const report = reconcileTotals(
      { nodsPublished: 10, reactions: 4, pointsGiven: 100 },
      { nodsPublished: 9, reactions: 4, pointsGiven: 120 },
    )
    expect(report.ok).toBe(false)
    expect(report.mismatches).toEqual([
      { metric: 'nodsPublished', source: 10, readModel: 9, delta: -1 },
      { metric: 'pointsGiven', source: 100, readModel: 120, delta: 20 },
    ])
  })

  it('treats a missing metric on either side as zero', () => {
    const report = reconcileTotals({ reactions: 2 }, { nodsPublished: 1 })
    expect(report.ok).toBe(false)
    expect(report.mismatches).toContainEqual({ metric: 'reactions', source: 2, readModel: 0, delta: -2 })
    expect(report.mismatches).toContainEqual({ metric: 'nodsPublished', source: 0, readModel: 1, delta: 1 })
  })
})

describe('analytics application', () => {
  it('reconciles source against read-model totals', async () => {
    const source: AnalyticsSourcePort = {
      getSourceTotals: vi.fn(async () => ({ nodsPublished: 5 })),
      getReadModelTotals: vi.fn(async () => ({ nodsPublished: 5 })),
    }
    const write: AnalyticsWritePort = {
      refresh: vi.fn(async () => {}),
      getBackfillRange: vi.fn(async () => ({ from: '2026-01-01', to: '2026-10-01' })),
    }
    const application = createAnalyticsApplication({ source, write })

    const report = await application.reconcile({ from: '2026-10-01', to: '2026-10-01' })
    expect(report.ok).toBe(true)
    expect(source.getSourceTotals).toHaveBeenCalledWith({ from: '2026-10-01', to: '2026-10-01' })
  })
})
