import { test as setup, expect } from '@playwright/test'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

// Authenticate once and persist the session so authenticated a11y specs reuse it.
// We call Better Auth's HTTP API directly (POST /api/auth/sign-in/email) rather than
// driving the login form, because the dev server intermittently fails to hydrate the
// client bundle — which would leave the form's submit handler inert. The API path is
// deterministic and sets the session cookie straight into the browser context.
// Credentials come from env with a fallback to the shared e2e test user.
const EMAIL = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const PASSWORD = process.env.E2E_PASSWORD ?? 'password'

export const STORAGE_STATE = 'tests/e2e/.auth/user.json'

setup('authenticate', async ({ page }) => {
  setup.setTimeout(60_000)

  // page.request shares the browser context's cookie jar, so cookies set here are
  // captured by storageState below.
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: EMAIL, password: PASSWORD },
  })

  if (!res.ok()) {
    throw new Error(
      `Sign-in API failed [${res.status()}] for ${EMAIL}: ${await res.text()}. ` +
        `Set E2E_EMAIL / E2E_PASSWORD to a valid seeded user.`,
    )
  }

  // Confirm the session actually authenticates a protected route (SSR sees the cookie).
  await page.goto('/settings', { waitUntil: 'domcontentloaded' })
  expect(page.url(), 'session cookie did not authenticate /settings').not.toContain('/login')

  const dir = dirname(STORAGE_STATE)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  await page.context().storageState({ path: STORAGE_STATE })
})
