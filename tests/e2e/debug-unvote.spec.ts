import { test } from '@playwright/test'

test('debug vote state', async ({ page }) => {
  page.on('console', msg => {
    if (msg.type() === 'error') console.log('CONSOLE ERR:', msg.text().substring(0, 500))
  })

  await page.goto('/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#email', 'test@thirdnod.com')
  await page.fill('#password', 'TestPass123!')
  await page.click('button[type="submit"]')
  await page.waitForFunction(() => !window.location.pathname.includes('/login'), { timeout: 15000 })

  await page.goto('/workspace/acme-corp-mbij/wall')
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(3000)

  // Count all cards
  const cards = page.locator('.break-inside-avoid')
  const count = await cards.count()
  console.log('Total note cards:', count)

  // Check first 3 cards
  for (let i = 0; i < Math.min(3, count); i++) {
    const card = cards.nth(i)
    const btn = card.locator('button').first()
    const cls = await btn.getAttribute('class')
    const txt = await btn.textContent()
    const isVoted = cls?.includes('brand') && !cls?.includes('hover:')
    console.log(`Card ${i}: text="${txt}", voted=${isVoted}, class_excerpt="${cls?.substring(cls.indexOf('border-'))}"`)
  }

  // Now click vote on first card
  const firstBtn = cards.first().locator('button').first()
  console.log('Clicking vote on first card...')
  await firstBtn.click()
  await page.waitForTimeout(3000)

  const afterCls = await firstBtn.getAttribute('class')
  const afterTxt = await firstBtn.textContent()
  console.log(`After click: text="${afterTxt}", class_excerpt="${afterCls?.substring(afterCls?.indexOf('border-'))}"`)
})
