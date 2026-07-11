import { test, expect } from '@playwright/test'

test.describe('Admin removal — app still works', () => {
  test('homepage loads without errors', async ({ page }) => {
    const consoleErrors: string[] = []
    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })

    const response = await page.goto('/')
    expect(response?.status()).toBeLessThan(500)
    await page.waitForLoadState('networkidle')

    const criticalErrors = consoleErrors.filter(
      e => e.includes('admin') || e.includes('Cannot find module') || e.includes('chunk'),
    )
    expect(criticalErrors).toHaveLength(0)
  })

  test('login page loads correctly', async ({ page }) => {
    const response = await page.goto('/login')
    expect(response?.status()).toBeLessThan(500)
    await page.waitForLoadState('networkidle')

    await expect(page.locator('#email')).toBeVisible({ timeout: 10000 })
    await expect(page.locator('#password')).toBeVisible()
    await expect(page.locator('button[type="submit"]')).toBeVisible()
  })

  test('signup page loads correctly', async ({ page }) => {
    const response = await page.goto('/signup')
    expect(response?.status()).toBeLessThan(500)
    await page.waitForLoadState('networkidle')

    await expect(page.locator('button[type="submit"]')).toBeVisible({ timeout: 10000 })
  })

  test('/admin redirects away from admin', async ({ page }) => {
    await page.goto('/admin')
    await page.waitForLoadState('networkidle')

    expect(page.url()).not.toContain('/admin')
  })

  test('/admin/dashboard redirects away from admin', async ({ page }) => {
    await page.goto('/admin/dashboard')
    await page.waitForLoadState('networkidle')

    expect(page.url()).not.toContain('/admin')
  })

  test('/admin/settings redirects away from admin', async ({ page }) => {
    await page.goto('/admin/settings')
    await page.waitForLoadState('networkidle')

    expect(page.url()).not.toContain('/admin')
  })

  test('/admin/shop/products redirects away from admin', async ({ page }) => {
    await page.goto('/admin/shop/products')
    await page.waitForLoadState('networkidle')

    expect(page.url()).not.toContain('/admin')
  })

  test('no server errors on non-admin pages', async ({ page }) => {
    const failedRequests: string[] = []
    page.on('response', resp => {
      if (resp.status() >= 500) {
        failedRequests.push(`${resp.status()} ${resp.url()}`)
      }
    })

    for (const path of ['/', '/login', '/signup', '/forgot-password']) {
      await page.goto(path)
      await page.waitForLoadState('networkidle')
    }

    expect(failedRequests).toHaveLength(0)
  })
})
