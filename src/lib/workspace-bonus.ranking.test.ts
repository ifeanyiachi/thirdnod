import { describe, it, expect } from 'vitest'
import {
  compareSuggestions,
  type RankableSuggestion,
} from './workspace-bonus.ranking'

function sort(items: RankableSuggestion[]) {
  return [...items].sort(compareSuggestions)
}

describe('compareSuggestions', () => {
  it('orders worst engagement tier first', () => {
    const sorted = sort([
      { tier: 'thriving', daysSince: 1 },
      { tier: 'disengaged', daysSince: 1 },
      { tier: 'cooling', daysSince: 1 },
      { tier: 'at_risk', daysSince: 1 },
      { tier: 'healthy', daysSince: 1 },
    ])
    expect(sorted.map((s) => s.tier)).toEqual([
      'disengaged',
      'at_risk',
      'cooling',
      'healthy',
      'thriving',
    ])
  })

  it('within a tier, longest-since-last-bonus comes first', () => {
    const sorted = sort([
      { tier: 'cooling', daysSince: 3 },
      { tier: 'cooling', daysSince: 30 },
      { tier: 'cooling', daysSince: 10 },
    ])
    expect(sorted.map((s) => s.daysSince)).toEqual([30, 10, 3])
  })

  it('never-bonused (null daysSince) ranks ahead of any bonused peer in the same tier', () => {
    const sorted = sort([
      { tier: 'healthy', daysSince: 90 },
      { tier: 'healthy', daysSince: null },
    ])
    expect(sorted[0].daysSince).toBeNull()
  })

  it('deprioritizes an unknown/null tier just below thriving', () => {
    const sorted = sort([
      { tier: 'thriving', daysSince: 1 },
      { tier: null, daysSince: 1 },
      { tier: 'healthy', daysSince: 1 },
    ])
    expect(sorted.map((s) => s.tier)).toEqual(['healthy', null, 'thriving'])
  })
})
