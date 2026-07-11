import { test } from '@playwright/test'

test('debug login redirect', async ({ page }) => {
  // Listen for console errors
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text())
  })
  page.on('response', resp => {
    if (resp.url().includes('sign-in') || resp.url().includes('auth')) {
      console.log('AUTH RESPONSE:', resp.status(), resp.url())
    }
  })

  await page.goto('http://localhost:3100/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#email', 'test@thirdnod.com')
  await page.fill('#password', 'TestPass123!')
  await page.click('button[type="submit"]')
  await page.waitForTimeout(5000)

  console.log('FINAL URL:', page.url())

  // Check for error messages
  const errorDiv = page.locator('[class*="destructive"]')
  if (await errorDiv.count() > 0) {
    const errorText = await errorDiv.textContent()
    console.log('ERROR MESSAGE:', errorText)
  }

  const bodyText = await page.locator('body').textContent()
  console.log('BODY (200):', bodyText?.substring(0, 200))
})
