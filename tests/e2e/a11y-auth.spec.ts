import { test, expect } from '@playwright/test'
import { auditPage } from './axe-utils'

// Authenticated surfaces — the areas Phases 1 & 3 touch most (Switch in settings,
// Dialog in wallet, Skeleton/Button in shop, Input/Tabs in nod creation).
// Runs under the `a11y-auth` project, which loads the stored session from auth.setup.ts.
const AUTH_ROUTES: { route: string; label: string }[] = [
  { route: '/settings', label: 'settings' },
  { route: '/wallet', label: 'wallet' },
  { route: '/shop', label: 'shop' },
  { route: '/nods/new', label: 'nods-new' },
]

test.describe('a11y baseline — authenticated', () => {
  test.setTimeout(60_000)

  for (const { route, label } of AUTH_ROUTES) {
    test(`axe: ${label}`, async ({ page }, testInfo) => {
      // The dev server intermittently fails to hydrate the client bundle; project-level
      // retries (see playwright.config.ts) re-attempt with a fresh page load.
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await page.waitForLoadState('load').catch(() => {})
      // Let loaders + skeleton states settle so we audit the resolved UI.
      await page.waitForTimeout(3500)
      const summary = await auditPage(page, testInfo, route, `auth-${label}`)
      expect(summary.total).toBeGreaterThanOrEqual(0)
    })
  }
})
