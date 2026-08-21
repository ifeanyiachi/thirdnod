// Pure ranking logic for "Recognize soon" bonus suggestions.
// Kept separate from workspace-bonus.functions.ts (which imports the DB) so it
// can be unit-tested without env/DB setup.

const TIER_PRIORITY: Record<string, number> = {
  disengaged: 0,
  at_risk: 1,
  cooling: 2,
  healthy: 3,
  thriving: 4,
}

export type RankableSuggestion = {
  tier: string | null
  daysSince: number | null
}

// Worst engagement tier first; within a tier, longest-since-last-bonus first
// (never bonused counts as longest). Unknown tier (no signal) is deprioritized,
// ranking just below healthy and above thriving.
export function compareSuggestions(
  a: RankableSuggestion,
  b: RankableSuggestion,
): number {
  const ta = a.tier && a.tier in TIER_PRIORITY ? TIER_PRIORITY[a.tier] : 3.5
  const tb = b.tier && b.tier in TIER_PRIORITY ? TIER_PRIORITY[b.tier] : 3.5
  if (ta !== tb) return ta - tb
  const da = a.daysSince ?? Number.MAX_SAFE_INTEGER
  const db_ = b.daysSince ?? Number.MAX_SAFE_INTEGER
  return db_ - da
}
