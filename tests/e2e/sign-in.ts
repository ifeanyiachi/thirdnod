import { expect, test, type Page } from '@playwright/test'

/**
 * Signs in through the API. The production build allows 3 sign-ins per 10 seconds, and the
 * specs share one user, so a refused one waits as told. The wait isn't taken from the test's time.
 */
export async function apiSignIn(page: Page, baseURL: string, credentials: { email: string; password: string }) {
  for (let attempt = 0; ; attempt++) {
    const res = await page.request.post('/api/auth/sign-in/email', {
      data: credentials,
      headers: { Origin: new URL(baseURL).origin },
    })
    if (res.status() !== 429 || attempt === 4) {
      expect(res.ok(), `sign-in failed: ${res.status()}`).toBeTruthy()
      return
    }
    const waitMs = (Number(res.headers()['x-retry-after']) || 10) * 1000 + 500
    test.info().setTimeout(test.info().timeout + waitMs)
    await page.waitForTimeout(waitMs)
  }
}
