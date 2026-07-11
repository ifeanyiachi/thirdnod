import { test, expect } from '@playwright/test'

async function goToWorkspaceStep(page: import('@playwright/test').Page) {
  await page.goto('/open-workspace')
  await expect(page.getByText('Name your workspace')).toBeVisible()
  // Wait for hydration — the button must be interactive
  await page.waitForLoadState('networkidle')
}

async function fillWorkspaceAndContinue(page: import('@playwright/test').Page, name: string) {
  await goToWorkspaceStep(page)
  await page.locator('#ws-name').fill(name)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('Create your account')).toBeVisible({ timeout: 10000 })
}

test.describe('Open Workspace flow', () => {
  test('loads the page and shows workspace name form', async ({ page }) => {
    await goToWorkspaceStep(page)
    await expect(page.locator('h1')).toContainText('Thirdnod')
    await expect(page.locator('#ws-name')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue' })).toBeVisible()
  })

  test('requires workspace name before continuing', async ({ page }) => {
    await goToWorkspaceStep(page)
    await page.getByRole('button', { name: 'Continue' }).click()
    // Should still be on the workspace step
    await expect(page.getByText('Name your workspace')).toBeVisible()
  })

  test('advances to account step after entering workspace name', async ({ page }) => {
    await fillWorkspaceAndContinue(page, 'Test Company')
    await expect(page.getByText('Test Company')).toBeVisible()
  })

  test('account step shows all fields and Google OAuth button', async ({ page }) => {
    await fillWorkspaceAndContinue(page, 'Acme Corp')

    await expect(page.getByLabel('Full name')).toBeVisible()
    await expect(page.getByLabel('Email')).toBeVisible()
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible()
    await expect(page.getByLabel('Confirm password')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Google/ })).toBeVisible()
  })

  test('account step validates password mismatch', async ({ page }) => {
    await fillWorkspaceAndContinue(page, 'Acme Corp')

    await page.getByLabel('Full name').fill('Jane Doe')
    await page.getByLabel('Email').fill('jane@example.com')
    await page.getByLabel('Password', { exact: true }).fill('StrongPass1')
    await page.getByLabel('Confirm password').fill('DifferentPass1')
    await page.getByRole('button', { name: 'Create account' }).click()

    await expect(page.getByText('Passwords do not match')).toBeVisible()
  })

  test('account step validates password strength', async ({ page }) => {
    await fillWorkspaceAndContinue(page, 'Acme Corp')

    await page.getByLabel('Full name').fill('Jane Doe')
    await page.getByLabel('Email').fill('jane@example.com')
    // Remove minLength so native validation doesn't block our custom check
    await page.getByLabel('Password', { exact: true }).evaluate((el: HTMLInputElement) => el.removeAttribute('minLength'))
    await page.getByLabel('Password', { exact: true }).fill('weak')
    await page.getByLabel('Confirm password').evaluate((el: HTMLInputElement) => el.removeAttribute('minLength'))
    await page.getByLabel('Confirm password').fill('weak')
    await page.getByRole('button', { name: 'Create account' }).click()

    await expect(page.getByText('Password must be at least 8 characters')).toBeVisible()
  })

  test('account step validates password complexity', async ({ page }) => {
    await fillWorkspaceAndContinue(page, 'Acme Corp')

    await page.getByLabel('Full name').fill('Jane Doe')
    await page.getByLabel('Email').fill('jane@example.com')
    await page.getByLabel('Password', { exact: true }).fill('alllowercase1')
    await page.getByLabel('Confirm password').fill('alllowercase1')
    await page.getByRole('button', { name: 'Create account' }).click()

    await expect(page.getByText('Password must include uppercase, lowercase, and a number')).toBeVisible()
  })

  test('back button returns to workspace step', async ({ page }) => {
    await fillWorkspaceAndContinue(page, 'Acme Corp')

    await page.getByText('Back to workspace details').click()
    await expect(page.getByText('Name your workspace')).toBeVisible()
  })

  test('direct nav to ?step=create without workspaceName shows workspace form', async ({ page }) => {
    await page.goto('/open-workspace?step=create')
    await expect(page.getByText('Name your workspace')).toBeVisible()
  })

  test('description field is optional', async ({ page }) => {
    await fillWorkspaceAndContinue(page, 'No Description Inc')
    await expect(page.getByText('No Description Inc')).toBeVisible()
  })

  test('marketing page has CTA link to open-workspace', async ({ page }) => {
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const link = page.locator('a[href="/open-workspace"]')
    await expect(link).toBeVisible()
  })
})
