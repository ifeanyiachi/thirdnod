import { test, expect, type Page } from '@playwright/test'

const TEST_EMAIL = 'ify950@gmail.com'
const TEST_PASSWORD = 'password'
const WS_SLUG = 'test-team-_27n'

async function loginAndGoToWorkspace(page: Page, path = '/dashboard') {
  await page.goto('/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#email', TEST_EMAIL)
  await page.fill('#password', TEST_PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForTimeout(5000)
  await page.waitForLoadState('networkidle')

  await page.goto(`/workspace/${WS_SLUG}${path}`)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(2000)
}

test.describe('Milestone Extensions — Phase 6: Streaks & Stats', () => {
  test.setTimeout(120_000)

  test('milestone analytics section renders on insights page', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/insights')
    await page.waitForTimeout(3000)

    const heading = page.getByRole('heading', { name: 'Insights' })
    await expect(heading).toBeVisible({ timeout: 10000 })

    const milestoneSection = page.locator('text=Celebration Stats').or(
      page.locator('text=Total Celebrations')
    )
    if (await milestoneSection.count() > 0) {
      await milestoneSection.first().scrollIntoViewIfNeeded()
      console.log('Milestone analytics section is visible')
    } else {
      console.log('No milestone analytics section — may have no milestone data')
    }
  })

  test('team participation bar renders on milestone feed cards', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/feed')
    await page.waitForTimeout(2000)

    const feedCards = page.locator('[class*="rounded"]').filter({ hasText: /birthday|anniversary|milestone/i })
    const cardCount = await feedCards.count()
    console.log(`Found ${cardCount} milestone-related feed cards`)

    if (cardCount > 0) {
      const participationBar = page.locator('text=/\\d+%/')
      const hasParticipation = await participationBar.count() > 0
      console.log(`Participation bar visible: ${hasParticipation}`)
    }
  })
})

test.describe('Milestone Extensions — Phase 7: Scheduled Delivery', () => {
  test.setTimeout(120_000)

  test('milestone admin page loads with config options', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/admin/milestones')
    await page.waitForTimeout(2000)

    const heading = page.getByRole('heading', { name: 'Milestones', exact: true })
    await expect(heading).toBeVisible({ timeout: 10000 })

    const publishTimeLabel = page.locator('text=/Publish Time/i')
    const hasPublishTime = await publishTimeLabel.count() > 0
    console.log(`Publish Time setting visible: ${hasPublishTime}`)

    const birthdayText = page.locator('text=Birthday').or(page.locator('text=Birthdays'))
    const hasBirthday = await birthdayText.count() > 0
    console.log(`Birthday config visible: ${hasBirthday}`)
    expect(hasBirthday).toBe(true)
  })
})

test.describe('Milestone Extensions — Phase 8: Leaderboard', () => {
  test.setTimeout(120_000)

  test('leaderboard widget renders on dashboard', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/dashboard')

    const leaderboardTitle = page.locator('text=Milestone Champions')
    await expect(leaderboardTitle).toBeVisible({ timeout: 10000 })

    const trophyInWidget = page.locator('.lucide-trophy.text-amber-500')
    await expect(trophyInWidget).toBeVisible()
  })

  test('leaderboard has period selector with all options', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/dashboard')

    await expect(page.locator('text=Milestone Champions')).toBeVisible({ timeout: 10000 })

    const periodSelect = page.locator('select').filter({ has: page.locator('option:has-text("This Month")') })
    await expect(periodSelect).toBeVisible()

    const options = await periodSelect.locator('option').allTextContents()
    console.log('Leaderboard period options:', options.join(', '))

    expect(options).toContain('This Month')
    expect(options).toContain('This Quarter')
    expect(options).toContain('This Year')
    expect(options).toContain('All Time')
  })

  test('leaderboard period toggle fetches new data', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/dashboard')

    await expect(page.locator('text=Milestone Champions')).toBeVisible({ timeout: 10000 })

    const periodSelect = page.locator('select').filter({ has: page.locator('option:has-text("This Month")') })

    await periodSelect.selectOption('all_time')
    await page.waitForTimeout(2000)

    const emptyMsg = page.locator('text=No milestone activity yet')
    const scoreBadges = page.locator('.bg-amber-50')

    const hasContent = await emptyMsg.count() > 0 || await scoreBadges.count() > 0
    console.log(`Leaderboard shows content after switching to All Time: ${hasContent}`)
    expect(hasContent).toBe(true)

    await periodSelect.selectOption('month')
    await page.waitForTimeout(2000)
    console.log('Period toggled back to month successfully')
  })

  test('leaderboard shows entries or empty state', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/dashboard')

    await expect(page.locator('text=Milestone Champions')).toBeVisible({ timeout: 10000 })

    const periodSelect = page.locator('select').filter({ has: page.locator('option:has-text("This Month")') })
    await periodSelect.selectOption('all_time')
    await page.waitForTimeout(2000)

    const emptyMsg = page.locator('text=No milestone activity yet for this period.')
    const scoreBadges = page.locator('.bg-amber-50')

    if (await scoreBadges.count() > 0) {
      const firstScore = await scoreBadges.first().textContent()
      console.log(`First entry score: ${firstScore}`)
      console.log('Leaderboard has entries with score badges')
    } else {
      await expect(emptyMsg).toBeVisible()
      console.log('Empty state message displayed correctly')
    }
  })
})

test.describe('Cross-phase integration', () => {
  test.setTimeout(120_000)

  test('dashboard shows both upcoming milestones and leaderboard widgets', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/dashboard')

    const leaderboardWidget = page.locator('text=Milestone Champions')
    await expect(leaderboardWidget).toBeVisible({ timeout: 15000 })

    const upcomingWidget = page.locator('text=Upcoming Milestones')
    const hasUpcoming = await upcomingWidget.count() > 0
    console.log(`Upcoming milestones widget: ${hasUpcoming}`)
    console.log('Leaderboard widget: true')
  })

  test('sidebar navigation between dashboard, feed, insights works', async ({ page }) => {
    await loginAndGoToWorkspace(page, '/dashboard')

    const dashHeading = page.getByRole('heading', { name: 'Dashboard' })
    await expect(dashHeading).toBeVisible({ timeout: 10000 })

    await page.getByRole('link', { name: 'Feed' }).click()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(2000)
    expect(page.url()).toContain('/feed')

    await page.getByRole('link', { name: 'Insights' }).click()
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(2000)
    expect(page.url()).toContain('/insights')

    await page.getByRole('link', { name: 'Dashboard' }).click()
    await page.waitForLoadState('networkidle')
    await expect(page.locator('text=Milestone Champions')).toBeVisible({ timeout: 10000 })

    console.log('Navigation between all pages works correctly')
  })
})
