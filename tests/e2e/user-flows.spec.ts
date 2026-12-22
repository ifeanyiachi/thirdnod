import { test, expect, type Page } from '@playwright/test'

// Signed-in gift flows in the card composer. They write drafts and cart items
// for the shared test account: run against the staging database, not production.

const TEST_EMAIL = 'ify950@gmail.com'
const TEST_PASSWORD = 'password'

async function login(page: Page, baseURL: string) {
  const res = await page.request.post('/api/auth/sign-in/email', {
    data: { email: TEST_EMAIL, password: TEST_PASSWORD },
    headers: { Origin: baseURL },
  })
  expect(res.ok()).toBe(true)
}

/**
 * Open the composer (optionally from the cart) and type the message. The dev
 * server sometimes fails to hydrate; reload until typing reaches React (the
 * card's character counter appears).
 */
async function openComposer(page: Page, message: string, path = '/nods/new') {
  const textbox = page.getByRole('textbox', { name: 'Your message' })
  await page.goto(path, { waitUntil: 'domcontentloaded' })
  await expect(async () => {
    await textbox.fill(message)
    try {
      await expect(page.getByText(`${message.length} / 3,000`)).toBeVisible({ timeout: 5_000 })
    } catch (err) {
      await page.reload({ waitUntil: 'domcontentloaded' })
      throw err
    }
  }).toPass({ timeout: 120_000 })
}

/** The send button reads "Continue to payment" once a gift is attached (inside the Send sheet on mobile). */
async function expectContinueToPayment(page: Page, firstName: string) {
  const openDelivery = page.getByRole('button', { name: `Send to ${firstName}` })
  if (await openDelivery.isVisible()) await openDelivery.click()
  await expect(page.getByRole('button', { name: 'Continue to payment' })).toBeVisible()
}

/** Open the gift drawer from the gift space under the card (mobile) or the gifts pane (desktop). */
async function openGiftDrawer(page: Page, firstName: string) {
  await page.getByRole('button', { name: new RegExp(`^(Add a gift for ${firstName}|Browse all gifts$)`) }).click()
  await expect(page.getByRole('button', { name: 'Back to the card' })).toBeVisible({ timeout: 10_000 })
}

test.describe('User flows', () => {
  test.setTimeout(240_000)

  test('1. Write a nod and add a gift from the gift space', async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await openComposer(page, 'You have been such an amazing friend. Thank you for all the support and kindness.')
    await page.getByRole('textbox', { name: 'Who is this nod for?' }).fill('Jane Doe')

    await openGiftDrawer(page, 'Jane')
    await page.getByRole('textbox', { name: 'Search gifts' }).fill('Mug')
    await page.getByRole('button', { name: 'View Custom Name Mug' }).click()
    await page.getByRole('button', { name: 'Add to gift' }).click()
    await expect(page.getByRole('button', { name: 'Added!' })).toBeVisible()
    await page.getByRole('button', { name: 'Back to gifts' }).click()
    await expect(page.getByRole('button', { name: 'View Custom Name Mug, added' })).toBeVisible()
    await page.getByRole('button', { name: 'Back to the card' }).click()

    // The gift now shows, with Remove and a way to add another.
    await expect(page.getByRole('button', { name: 'Add another gift' })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Remove / })).toBeVisible()
    await expectContinueToPayment(page, 'Jane')
  })

  test('2. Add to cart in the shop, then write the nod', async ({ page, baseURL, isMobile }) => {
    await login(page, baseURL!)
    await page.goto('/shop', { waitUntil: 'domcontentloaded' })

    const addToCart = page.getByRole('button', { name: 'Add to cart' }).first()
    await expect(async () => {
      await addToCart.click()
      await expect(page.getByText(/item(s)? in cart/)).toBeVisible({ timeout: 5_000 })
    }).toPass({ timeout: 120_000 })

    await page.getByRole('link', { name: isMobile ? 'Create nod' : 'Continue to create nod' }).click()
    await page.waitForURL(/\/nods\/new/)

    // The cart's gifts come along into the gift space.
    await openComposer(page, 'A gift from the shop, just for you!', page.url())
    await expect(page.getByRole('button', { name: 'Add another gift' })).toBeVisible({ timeout: 15_000 })
    await page.getByRole('textbox', { name: 'Who is this nod for?' }).fill('John Smith')
    await expectContinueToPayment(page, 'John')
  })

  test('3. Add store credit as the gift', async ({ page, baseURL }) => {
    await login(page, baseURL!)
    await openComposer(page, 'Here is some store credit for you!')
    await page.getByRole('textbox', { name: 'Who is this nod for?' }).fill('Sarah Wilson')

    await openGiftDrawer(page, 'Sarah')
    await page.getByRole('textbox', { name: 'Search gifts' }).fill('credit')
    const selectAmount = page.getByRole('button', { name: /^View .*credit/i }).first()
    await expect(selectAmount.or(page.getByText(/no gifts/i)).first()).toBeVisible({ timeout: 15_000 })
    test.skip(!(await selectAmount.isVisible()), 'No store credit product in this database')

    await selectAmount.click()
    const amount = page.locator('input[type="number"]')
    if (await amount.isVisible({ timeout: 2_000 }).catch(() => false)) await amount.fill('5000')
    await page.getByRole('button', { name: /^Add .* credit$/ }).click()
    await expect(page.getByRole('button', { name: 'Added!' })).toBeVisible()

    await page.getByRole('button', { name: 'Back to gifts' }).click()
    await page.getByRole('button', { name: 'Back to the card' }).click()
    await expect(page.getByRole('button', { name: 'Add another gift' })).toBeVisible()
    await expectContinueToPayment(page, 'Sarah')
  })

  test('4. Add and remove a gift from the gifts pane', async ({ page, baseURL, isMobile }) => {
    test.skip(isMobile, 'The gifts pane shows on wide screens only')
    await page.setViewportSize({ width: 1440, height: 900 })
    await login(page, baseURL!)
    await openComposer(page, 'Happy birthday! Wishing you a wonderful year ahead.')
    await page.getByRole('textbox', { name: 'Who is this nod for?' }).fill('Tunde Bello')

    const pane = page.getByRole('complementary', { name: 'Gifts' })
    await expect(pane.getByRole('heading', { name: 'A gift for Tunde?' })).toBeVisible()
    const add = pane.getByRole('button', { name: /^Add .+, / }).first()
    await expect(add).toBeVisible({ timeout: 15_000 })
    const giftName = (await add.getAttribute('aria-label'))!.replace(/^Add (.+), .*$/, '$1')
    await add.click()

    // The pick stays in the pane, marked as added, and the card's gift space shows it.
    await expect(pane.getByRole('button', { name: `Remove ${giftName}` })).toHaveText('Added')
    await expect(page.getByRole('button', { name: 'Continue to payment' })).toBeVisible()

    await pane.getByRole('button', { name: `Remove ${giftName}` }).click()
    const escaped = giftName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    await expect(pane.getByRole('button', { name: new RegExp(`^Add ${escaped}, `) })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Continue to payment' })).toBeHidden()
  })
})
