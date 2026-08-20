import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3100',
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'pnpm run dev',
    port: 3100,
    reuseExistingServer: !process.env.CI,
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testIgnore: [/auth\.setup\.ts/, /a11y-auth\.spec\.ts/],
    },
    {
      name: 'mobile',
      use: { ...devices['Pixel 5'] },
      testIgnore: [/auth\.setup\.ts/, /a11y-auth\.spec\.ts/],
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
