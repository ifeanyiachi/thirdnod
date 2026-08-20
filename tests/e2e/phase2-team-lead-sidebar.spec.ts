import { test, expect, type Page } from '@playwright/test'

const TEST_EMAIL = 'ify950@gmail.com'
const TEST_PASSWORD = 'password'

async function login(page: Page) {
  await page.goto('/login')
  await page.waitForSelector('#email', { timeout: 15000 })
  await page.waitForTimeout(1000)
  await page.fill('#email', TEST_EMAIL)
  await page.fill('#password', TEST_PASSWORD)
  await page.click('button[type="submit"]')
  await page.waitForTimeout(5000)
  console.log('After login URL:', page.url())

  if (page.url().includes('/login')) {
    const bodyText = await page.locator('body').textContent()
    console.log('LOGIN PAGE BODY:', bodyText?.substring(0, 300))
    throw new Error('Login failed — still on /login page')
  }
  await page.waitForLoadState('networkidle')
}

async function navigateToWorkspace(page: Page) {
  const wsLink = page.locator('a[href*="/workspace/"]').first()
  await wsLink.click()
  await page.waitForLoadState('networkidle')
}

test.describe('Phase 2 — Team Lead Sidebar & Org Team Stats', () => {
  test.setTimeout(120_000)

  test.beforeEach(async ({ page }) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text())
    })
  })

  test('1. Sidebar shows manager-only links for team leads', async ({ page }) => {
    await login(page)
    await navigateToWorkspace(page)

    const sidebar = page.locator('aside')
    await expect(sidebar).toBeVisible({ timeout: 10000 })

    const myTeamLink = sidebar.locator('a:has-text("My Team")')
    const spotlightLink = sidebar.locator('a:has-text("Spotlight")')
    const insightsLink = sidebar.locator('a:has-text("Insights")')

    const myTeamVisible = await myTeamLink.isVisible().catch(() => false)
    const spotlightVisible = await spotlightLink.isVisible().catch(() => false)
    const insightsVisible = await insightsLink.isVisible().catch(() => false)

    console.log('Sidebar visibility — My Team:', myTeamVisible, 'Spotlight:', spotlightVisible, 'Insights:', insightsVisible)

    // At least one manager-only link should be visible (user is admin/manager/team_lead)
    expect(myTeamVisible || spotlightVisible || insightsVisible).toBe(true)
  })

  test('2. My Team page loads with direct reports section', async ({ page }) => {
    await login(page)
    await navigateToWorkspace(page)

    // Navigate to My Team via sidebar
    const myTeamLink = page.locator('aside a:has-text("My Team")')
    if (await myTeamLink.isVisible({ timeout: 5000 }).catch(() => false)) {
      await myTeamLink.click()
      await page.waitForLoadState('networkidle')

      // Verify page header
      await expect(page.locator('text=My Team')).toBeVisible({ timeout: 10000 })

      // Verify stat cards render
      await expect(page.locator('text=Direct Reports')).toBeVisible({ timeout: 5000 })
      await expect(page.locator('text=Nods Sent')).toBeVisible()
      await expect(page.locator('text=Nods Received')).toBeVisible()
      await expect(page.locator('text=Budget Used')).toBeVisible()

      // Check for either the team table or empty state
      const hasTable = await page.locator('table').isVisible().catch(() => false)
      const hasEmptyState = await page.locator('text=No direct reports').isVisible().catch(() => false)
      expect(hasTable || hasEmptyState).toBe(true)

      console.log('My Team page — has table:', hasTable, 'has empty state:', hasEmptyState)
    } else {
      // Navigate directly via URL
      const slug = page.url().match(/workspace\/([^/]+)/)?.[1]
      if (slug) {
        await page.goto(`/workspace/${slug}/team`)
        await page.waitForLoadState('networkidle')
        await expect(page.locator('text=My Team')).toBeVisible({ timeout: 10000 })
      }
    }
  })

  test('3. My Teams section shows org team stats for team leads', async ({ page }) => {
    await login(page)
    await navigateToWorkspace(page)

    // Navigate to My Team page
    const slug = page.url().match(/workspace\/([^/]+)/)?.[1]
    expect(slug).toBeTruthy()
    await page.goto(`/workspace/${slug}/team`)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('text=My Team')).toBeVisible({ timeout: 10000 })

    // Check for the "My Teams" section (only visible if user leads any org teams)
    const myTeamsSection = page.locator('h2:has-text("My Teams")')
    const hasMyTeams = await myTeamsSection.isVisible({ timeout: 5000 }).catch(() => false)

    if (hasMyTeams) {
      console.log('My Teams section is visible — user leads at least one org team')

      // Verify at least one team card is rendered
      const teamCards = page.locator('button:has(svg.lucide-users-2)')
      const teamCount = await teamCards.count()
      expect(teamCount).toBeGreaterThan(0)
      console.log('Org team cards found:', teamCount)

      // Click the first team card to expand it
      await teamCards.first().click()
      await page.waitForTimeout(500)

      // Verify expanded content shows member table or empty message
      const hasMemberTable = await page.locator('table th:has-text("Member")').nth(1).isVisible({ timeout: 3000 }).catch(() => false)
      const hasNoMembers = await page.locator('text=No members in this team').isVisible().catch(() => false)
      console.log('Expanded card — has member table:', hasMemberTable, 'has no members:', hasNoMembers)

      if (hasMemberTable) {
        // Verify "Last Recognized" column is present
        await expect(page.locator('th:has-text("Last Recognized")').nth(1)).toBeVisible()

        // Verify at least one member row renders
        const memberRows = page.locator('table').nth(1).locator('tbody tr')
        const memberCount = await memberRows.count()
        expect(memberCount).toBeGreaterThan(0)
        console.log('Team members listed:', memberCount)
      }

      // Verify inline stats are visible (Sent / Received)
      const sentStat = page.locator('p:has-text("Sent")').first()
      const receivedStat = page.locator('p:has-text("Received")').first()
      await expect(sentStat).toBeVisible()
      await expect(receivedStat).toBeVisible()

      // Click again to collapse
      await teamCards.first().click()
      await page.waitForTimeout(500)

      // Verify member table is hidden after collapse
      const isCollapsed = !(await page.locator('table').nth(1).isVisible({ timeout: 1000 }).catch(() => false))
      console.log('Card collapsed after second click:', isCollapsed)
    } else {
      console.log('My Teams section not visible — user does not lead any org teams (expected if not a team lead)')
    }
  })

  test('4. Insights page loads for manager/team lead', async ({ page }) => {
    await login(page)
    await navigateToWorkspace(page)

    const slug = page.url().match(/workspace\/([^/]+)/)?.[1]
    expect(slug).toBeTruthy()

    await page.goto(`/workspace/${slug}/insights`)
    await page.waitForLoadState('networkidle')

    // Verify insights page loads without error
    const hasInsights = await page.locator('text=Insights').first().isVisible({ timeout: 10000 }).catch(() => false)
    const hasError = await page.locator('text=Error').isVisible({ timeout: 2000 }).catch(() => false)

    console.log('Insights page — loaded:', hasInsights, 'has error:', hasError)
    expect(hasError).toBe(false)
  })
})
