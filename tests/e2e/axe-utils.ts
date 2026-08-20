import AxeBuilder from '@axe-core/playwright'
import type { Page, TestInfo } from '@playwright/test'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const OUT_DIR = join(process.cwd(), 'test-results', 'a11y')

export type AxeSummary = {
  route: string
  label: string
  total: number
  byImpact: Record<string, number>
  rules: string[]
}

// Runs axe on the current page, writes a per-route JSON report under
// test-results/a11y/ (gitignored), and returns a compact summary. It records
// violations rather than failing the run, so results can be tracked over time.
export async function auditPage(
  page: Page,
  testInfo: TestInfo,
  route: string,
  label: string,
): Promise<AxeSummary> {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()

  const byImpact: Record<string, number> = {}
  for (const v of results.violations) {
    const impact = v.impact ?? 'unknown'
    byImpact[impact] = (byImpact[impact] ?? 0) + v.nodes.length
  }

  const summary: AxeSummary = {
    route,
    label,
    total: results.violations.reduce((n, v) => n + v.nodes.length, 0),
    byImpact,
    rules: results.violations.map((v) => `${v.id} (${v.nodes.length})`),
  }

  if (!existsSync(OUT_DIR)) mkdirSync(OUT_DIR, { recursive: true })
  const safe = label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()
  writeFileSync(join(OUT_DIR, `${safe}.json`), JSON.stringify(results.violations, null, 2))

  await testInfo.attach(`axe-${safe}`, {
    body: JSON.stringify(summary, null, 2),
    contentType: 'application/json',
  })

  console.log(
    `[axe] ${label} (${route}): ${summary.total} violation nodes — ` +
      (summary.rules.length ? summary.rules.join(', ') : 'none'),
  )

  return summary
}
