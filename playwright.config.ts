import { defineConfig, devices } from '@playwright/test'

// CI covers the personal product only. Workspace specs (and one-off debug specs) need staging
// data CI doesn't seed; they still run locally when pointed at staging.
const CI_SKIP = process.env.CI
  ? [
      /milestone-extensions\.spec\.ts/,
      /milestone-smoke\.spec\.ts/,
      /open-workspace\.spec\.ts/,
      /phase2-points-voting\.spec\.ts/,
      /phase2-team-lead-sidebar\.spec\.ts/,
      /debug-[a-z-]+\.spec\.ts/,
      // TEMP: stale since the Oct 5 three-pane composer redesign; being rewritten.
      /user-flows\.spec\.ts/,
    ]
  : []

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  // CI logs each test as it runs; the html report is uploaded as an artifact on failure.
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'html',
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'on-first-retry',
  },
  webServer: {
    // CI serves the production build (built in its own CI step with NODE_ENV=production; a build
    // under NODE_ENV=test emits jsxDEV calls that crash SSR). The dev server intermittently fails to
    // hydrate (see auth.setup.ts).
    command: process.env.CI ? 'pnpm start' : 'pnpm run dev',
    port: 3100,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
    env: process.env.CI ? { PORT: '3100' } : undefined,
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: [/auth\.setup\.ts/, /a11y-auth\.spec\.ts/, ...CI_SKIP],
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 5'] },
      testIgnore: [/auth\.setup\.ts/, /a11y-auth\.spec\.ts/, ...CI_SKIP],
    },
    {
      name: 'a11y-auth',
      testMatch: /a11y-auth\.spec\.ts/,
      dependencies: ['setup'],
      retries: 2,
      use: { ...devices['Desktop Chrome'], storageState: 'tests/e2e/.auth/user.json' },
    },
  ],
})
