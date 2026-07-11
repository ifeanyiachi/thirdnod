import { test, expect } from '@playwright/test'

const TEST_EMAIL = 'test@thirdnod.com'
const TEST_PASSWORD = 'TestPass123!'
const WORKSPACE_SLUG = 'acme-corp-mbij'

async function login(page: import('@playwright/test').Page) {
  await page.goto('/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#email', TEST_EMAIL)
  await page.fill('#password', TEST_PASSWORD)
  await page.click('button[type="submit"]')
  // Wait for navigation away from login page
  await page.waitForFunction(
    () => !window.location.pathname.includes('/login'),
    { timeout: 20000 },
  )
}

test.describe('Phase 2: Points Economy & Voting', () => {
  test.describe.configure({ mode: 'serial' })

  test('1. Login and navigate to workspace settings — see Points Economy section', async ({ page }) => {
    await login(page)
    await page.goto(`/workspace/${WORKSPACE_SLUG}/settings`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h2', { hasText: 'Points Economy' })).toBeVisible({ timeout: 10000 })
  })

  test('2. Configure points economy settings', async ({ page }) => {
    await login(page)
    await page.goto(`/workspace/${WORKSPACE_SLUG}/settings`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h2', { hasText: 'Points Economy' })).toBeVisible({ timeout: 10000 })

    // Set recognition mode to "Points"
    const economySection = page.locator('h2:has-text("Points Economy")').locator('..')
    const selects = economySection.locator('..').locator('select')
    const recModeSelect = selects.first()
    await recModeSelect.selectOption('points')

    // Find and fill the Monthly Points Allowance input
    const allowanceLabel = page.locator('label', { hasText: 'Monthly Points Allowance' })
    const allowanceInput = allowanceLabel.locator('..').locator('input[type="number"]')
    await allowanceInput.fill('50')

    // Click save
    await page.click('button:has-text("Save Economy Settings")')
    await page.waitForTimeout(2000)

    // Reload and verify persistence
    await page.reload()
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h2', { hasText: 'Points Economy' })).toBeVisible({ timeout: 10000 })

    // Verify allowance is 50
    const reloadedLabel = page.locator('label', { hasText: 'Monthly Points Allowance' })
    const reloadedInput = reloadedLabel.locator('..').locator('input[type="number"]')
    await expect(reloadedInput).toHaveValue('50')
  })

  test('3. Compose page shows points slider with allowance info', async ({ page }) => {
    await login(page)
    await page.goto(`/workspace/${WORKSPACE_SLUG}/notes/new`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1', { hasText: 'Send a Note' })).toBeVisible({ timeout: 10000 })

    // Points section should be visible since mode=points and allowance=50
    await expect(page.locator('label', { hasText: 'Points' })).toBeVisible({ timeout: 5000 })

    // Allowance text should show "of 50 remaining" or similar
    await expect(page.locator('text=/remaining/')).toBeVisible({ timeout: 5000 })

    // Range slider should exist
    await expect(page.locator('input[type="range"]')).toBeVisible()
  })

  test('4. Send a recognition note with points to Alice', async ({ page }) => {
    await login(page)
    await page.goto(`/workspace/${WORKSPACE_SLUG}/notes/new`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1', { hasText: 'Send a Note' })).toBeVisible({ timeout: 10000 })

    // Select recipient via the MemberPicker (placeholder: "Search members…")
    const searchInput = page.locator('input[placeholder="Search members…"]')
    await searchInput.click()
    await searchInput.fill('Alice')
    await page.waitForTimeout(800)
    // Click on Alice in the dropdown button
    await page.locator('button', { hasText: 'Alice Johnson' }).first().click()
    await page.waitForTimeout(300)

    // Fill in message
    await page.locator('textarea').fill('Great job on Phase 2! Your contributions to testing are truly appreciated.')

    // Set points to 5 via the range slider
    const slider = page.locator('input[type="range"]')
    await slider.fill('5')
    await expect(page.locator('text=5 pt')).toBeVisible()

    // Click Send Note
    await page.click('button:has-text("Send Note")')

    // Should navigate to wall
    await page.waitForFunction(
      () => window.location.pathname.includes('/wall'),
      { timeout: 20000 },
    )

    // Wall should show the note
    await expect(page.locator('h1', { hasText: 'Recognition Wall' })).toBeVisible({ timeout: 10000 })
  })

  test('5. Wall displays allowance badge and vote buttons', async ({ page }) => {
    await login(page)
    await page.goto(`/workspace/${WORKSPACE_SLUG}/wall`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1', { hasText: 'Recognition Wall' })).toBeVisible({ timeout: 10000 })

    // Allowance badge should be visible in header
    await expect(page.locator('text=Allowance')).toBeVisible({ timeout: 5000 })
    await expect(page.locator('text=/pts/')).toBeVisible()

    // At least one note card should exist
    const noteCards = page.locator('.break-inside-avoid')
    await expect(noteCards.first()).toBeVisible({ timeout: 10000 })

    // Each card should have a vote button (ThumbsUp icon button in the footer)
    const firstCardFooter = noteCards.first().locator('button').first()
    await expect(firstCardFooter).toBeVisible()
  })

  test('6. Vote and unvote on a note — full cycle', async ({ page }) => {
    await login(page)
    await page.goto(`/workspace/${WORKSPACE_SLUG}/wall`)
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(2000)

    const noteCards = page.locator('.break-inside-avoid')
    const firstCard = noteCards.first()
    await expect(firstCard).toBeVisible({ timeout: 5000 })

    const voteBtn = firstCard.locator('button').first()
    await expect(voteBtn).toBeVisible()

    // Initial state: not voted (no brand class)
    const initClass = await voteBtn.getAttribute('class') ?? ''
    const isInitVoted = initClass.includes('bg-brand/10')
    expect(isInitVoted).toBe(false)

    // Vote
    await voteBtn.click()
    await page.waitForTimeout(2000)

    // Should now show voted state
    const votedClass = await voteBtn.getAttribute('class') ?? ''
    expect(votedClass).toContain('bg-brand/10')
    const votedText = await voteBtn.textContent()
    expect(votedText).toContain('1')

    // Unvote
    await voteBtn.click()
    await page.waitForTimeout(2000)

    // Should revert to unvoted state
    const unvotedClass = await voteBtn.getAttribute('class') ?? ''
    expect(unvotedClass).not.toContain('bg-brand/10')

    // Page still works
    await expect(page.locator('h1', { hasText: 'Recognition Wall' })).toBeVisible()
  })

  test('7. Economy settings persist after reload', async ({ page }) => {
    await login(page)
    await page.goto(`/workspace/${WORKSPACE_SLUG}/settings`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h2', { hasText: 'Points Economy' })).toBeVisible({ timeout: 10000 })

    // Recognition mode should still be points
    const economySection = page.locator('h2:has-text("Points Economy")').locator('..').locator('..')
    const recModeSelect = economySection.locator('select').first()
    await expect(recModeSelect).toHaveValue('points')

    // Monthly allowance should be 50
    const allowanceLabel = page.locator('label', { hasText: 'Monthly Points Allowance' })
    const allowanceInput = allowanceLabel.locator('..').locator('input[type="number"]')
    await expect(allowanceInput).toHaveValue('50')
  })
})
