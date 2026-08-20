import { test } from '@playwright/test'

const SCREENSHOTS = 'C:/Users/M0906/AppData/Local/Temp/claude/C--Users-M0906-Documents-Projects-mvp-thirdnod/444ec7c4-09c0-4812-98da-58e687458b1d/scratchpad/screenshots'

test('milestone features smoke test', async ({ page }) => {
  test.setTimeout(90_000)

  page.on('console', msg => {
    if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text())
  })

  // Login
  await page.goto('http://localhost:3100/login')
  await page.waitForSelector('#email', { timeout: 15000 })
  await page.waitForTimeout(1000)

  await page.fill('#email', 'ify950@gmail.com')
  await page.fill('#password', 'password')
  await page.screenshot({ path: `${SCREENSHOTS}/00-before-submit.png`, fullPage: true })

  await page.click('button[type="submit"]')
  await page.waitForTimeout(5000)

  // Check for error message
  const errorDiv = page.locator('[class*="destructive"]')
  if (await errorDiv.count() > 0) {
    const errorText = await errorDiv.textContent()
    console.log('LOGIN ERROR:', errorText)
  }

  console.log('After login URL:', page.url())
  await page.screenshot({ path: `${SCREENSHOTS}/01-after-login.png`, fullPage: true })

  // If login failed, try to check unauthenticated pages
  const loggedIn = !page.url().includes('/login')

  if (loggedIn) {
    // Navigate to a workspace
    const wsLink = page.locator('a[href*="/workspace/"]').first()
    if (await wsLink.count() > 0) {
      await wsLink.click()
      await page.waitForTimeout(3000)
    }
    console.log('Workspace URL:', page.url())
    await page.screenshot({ path: `${SCREENSHOTS}/02-workspace.png`, fullPage: true })

    // Phase 2: Navigate to settings to check milestone config
    const settingsLink = page.locator('a[href*="/settings"]').first()
    if (await settingsLink.count() > 0) {
      await settingsLink.click()
      await page.waitForTimeout(3000)
      await page.screenshot({ path: `${SCREENSHOTS}/03-settings.png`, fullPage: true })

      const milestonesHeading = page.locator('text=Milestones & Celebrations')
      if (await milestonesHeading.count() > 0) {
        await milestonesHeading.scrollIntoViewIfNeeded()
        await page.waitForTimeout(500)
        const chevronBtn = page.locator('text=Birthdays').locator('..').locator('..').locator('button').last()
        if (await chevronBtn.count() > 0) {
          await chevronBtn.click()
          await page.waitForTimeout(500)
        }
        await page.screenshot({ path: `${SCREENSHOTS}/04-milestone-config.png`, fullPage: true })
      }
    }

    // Feed
    const feedLink = page.locator('a[href*="/feed"]').first()
    if (await feedLink.count() > 0) {
      await feedLink.click()
      await page.waitForTimeout(3000)
      await page.screenshot({ path: `${SCREENSHOTS}/05-feed.png`, fullPage: true })
    }

    // Dashboard (leaderboard)
    const dashLink = page.locator('a[href*="/dashboard"]').first()
    if (await dashLink.count() > 0) {
      await dashLink.click()
      await page.waitForTimeout(3000)
      await page.screenshot({ path: `${SCREENSHOTS}/07-dashboard.png`, fullPage: true })
    }

    // Insights (milestone analytics)
    const insightsLink = page.locator('a[href*="/insights"]').first()
    if (await insightsLink.count() > 0) {
      await insightsLink.click()
      await page.waitForTimeout(3000)
      await page.screenshot({ path: `${SCREENSHOTS}/08-insights.png`, fullPage: true })
    }
  } else {
    console.log('Login failed — testing unauthenticated pages only')
  }

  // Phase 5: Milestone card not-found page (public, no auth needed)
  await page.goto('http://localhost:3100/milestone-card/invalid-token')
  await page.waitForTimeout(3000)
  await page.screenshot({ path: `${SCREENSHOTS}/09-card-not-found.png`, fullPage: true })

  // Check if the card-not-found UI renders correctly
  const notFoundText = page.locator('text=Card Not Found')
  const hasNotFound = await notFoundText.count() > 0
  console.log('Card Not Found UI rendered:', hasNotFound)
})
