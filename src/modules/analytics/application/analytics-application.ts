import { reconcileTotals } from '../domain/reconciliation'
import type {
  AnalyticsApplication,
  AnalyticsApplicationDependencies,
} from './contracts'

export function createAnalyticsApplication(
  deps: AnalyticsApplicationDependencies,
): AnalyticsApplication {
  return {
    async reconcile(window) {
      const [source, readModel] = await Promise.all([
        deps.source.getSourceTotals(window),
        deps.source.getReadModelTotals(window),
      ])
      return reconcileTotals(source, readModel)
    },

    refresh(window) {
      return deps.write.refresh(window)
    },

    backfill() {
      return deps.write.getBackfillRange()
    },
  }
}
