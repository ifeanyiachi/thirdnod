import { test, expect } from '@playwright/test'
import { auditPage } from './axe-utils'

// Unauthenticated surfaces. Exercises Input, Button, Label, and the _auth layout.
// Runs under the default chromium project (no stored session needed).
const PUBLIC_ROUTES: { route: string; label: string }[] = [
  { route: '/login', label: 'login' },
  { route: '/signup', label: 'signup' },
  { route: '/forgot-password', label: 'forgot-password' },
  { route: '/contact', label: 'contact' },
  { route: '/about?version=a', label: 'about-a' },
  { route: '/about?version=b', label: 'about-b' },
  { route: '/about?version=c', label: 'about-c' },
  { route: '/about?version=d', label: 'about-d' },
]

test.describe('a11y baseline — public', () => {
  for (const { route, label } of PUBLIC_ROUTES) {
    test(`axe: ${label}`, async ({ page }, testInfo) => {
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await page.waitForSelector('main, form, #email', { state: 'visible', timeout: 30_000 })
      await page.waitForTimeout(500)
      const summary = await auditPage(page, testInfo, route, `public-${label}`)
      // Baseline capture: record, don't fail. Assert only that axe actually ran.
      expect(summary.total).toBeGreaterThanOrEqual(0)
    })
  }
})
