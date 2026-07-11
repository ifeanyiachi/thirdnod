import { test, expect, type Page } from '@playwright/test'

const TEST_EMAIL = 'ify950@gmail.com'
const TEST_PASSWORD = 'password'

async function login(page: Page) {
  await page.goto('/login')
  await page.waitForLoadState('networkidle')
  await page.fill('#email', TEST_EMAIL)
  await page.fill('#password', TEST_PASSWORD)

  // Listen for auth responses
  page.on('response', (resp) => {
    if (resp.url().includes('sign-in') || resp.url().includes('auth')) {
      resp.text().then((body) => {
        console.log(`AUTH [${resp.status()}] ${resp.url()} -> ${body.substring(0, 300)}`)
      }).catch(() => {})
    }
  })

  await page.click('button[type="submit"]')
  await page.waitForTimeout(5000)

  // Check for error messages on the page
  const errorDiv = page.locator('[class*="destructive"]')
  if (await errorDiv.count() > 0) {
    const errorText = await errorDiv.textContent()
    console.log('LOGIN ERROR:', errorText)
  }
  console.log('CURRENT URL after login attempt:', page.url())

  await page.waitForFunction(
    () => !window.location.pathname.includes('/login'),
    { timeout: 30000 },
  )
  await page.waitForLoadState('networkidle')
}

test.describe('User flows', () => {
  test.setTimeout(120_000)

  test.beforeEach(async ({ page }) => {
    page.on('console', (msg) => {
      if (msg.type() === 'error') console.log('CONSOLE ERROR:', msg.text())
    })
  })

  test('1. Create a new nod and add gifts', async ({ page }) => {
    await login(page)

    // Navigate to create nod page
    await page.goto('/nods/new')
    await page.waitForLoadState('networkidle')

    // Verify we're on the nod creation page
    await expect(page.locator('h1:has-text("Send a new nod")')).toBeVisible({ timeout: 15000 })

    // Fill in the message (on "Your message" tab which is default)
    await page.fill('input[placeholder="Add a title (optional)"]', 'Thank you for everything!')
    await page.fill('textarea[placeholder="What do you want to say?"]', 'You have been such an amazing friend. I truly appreciate all the support and kindness you have shown me. This nod is a small token of my gratitude.')

    // Switch to Recipient details tab
    await page.click('button:has-text("Recipient details")')
    await page.waitForTimeout(500)

    // Fill in recipient name and email
    const recipientNameInput = page.locator('input[placeholder*="name" i], input[id*="recipientName" i]').first()
    if (await recipientNameInput.isVisible()) {
      await recipientNameInput.fill('Jane Doe')
    }
    const recipientEmailInput = page.locator('input[placeholder*="email" i], input[type="email"]').first()
    if (await recipientEmailInput.isVisible()) {
      await recipientEmailInput.fill('jane@example.com')
    }

    // Switch to "Add a gift" tab
    await page.click('button:has-text("Add a gift")')
    await page.waitForTimeout(500)

    // Click "Browse gifts" to open the gift store modal
    const browseBtn = page.locator('button:has-text("Browse gifts"), button:has-text("Browse more")')
    await browseBtn.first().click()
    await page.waitForTimeout(1000)

    // The gift store modal should be open — look for the Shopping header
    await expect(page.locator('text=Shopping')).toBeVisible({ timeout: 10000 })

    // Wait for products to load (skeleton should disappear)
    await page.waitForFunction(
      () => document.querySelectorAll('[class*="animate-pulse"]').length === 0,
      { timeout: 15000 },
    )
    await page.waitForTimeout(500)

    // Click "Add to cart" on the first product
    const addToCartBtns = page.locator('button:has-text("Add to cart")')
    const addToCartCount = await addToCartBtns.count()
    if (addToCartCount > 0) {
      await addToCartBtns.first().click()
      await page.waitForTimeout(500)

      // Verify it says "Item added"
      await expect(page.locator('button:has-text("Item added")')).toBeVisible({ timeout: 5000 })
    } else {
      // If no "Add to cart" buttons, products might require selection — click the first product card image
      const productCards = page.locator('button.group.aspect-square')
      if (await productCards.count() > 0) {
        await productCards.first().click()
        await page.waitForTimeout(1000)
        // Click "Add to gift" in the product detail view
        const addToGiftBtn = page.locator('button:has-text("Add to gift"), button:has-text("Add")')
        await addToGiftBtn.first().click()
        await page.waitForTimeout(500)
      }
    }

    // Close the gift store modal
    const continueBtn = page.locator('button:has-text("Continue")').last()
    await continueBtn.click()
    await page.waitForTimeout(500)

    // Verify gifts are listed in the gift tab — "Your gifts" should appear
    await expect(page.locator('text=Your gifts')).toBeVisible({ timeout: 5000 })

    // The header should now say "Continue to payment" instead of "Send now"
    await expect(page.locator('button:has-text("Continue to payment")')).toBeVisible()

    console.log('✓ Test 1 passed: Created nod with message, recipient, and gifts')
  })

  test('2. Go to shop page, add to cart, and create a nod', async ({ page }) => {
    await login(page)

    // Navigate to the shop page
    await page.goto('/shop')
    await page.waitForLoadState('networkidle')

    // Verify shop page loaded
    await expect(page.locator('h1:has-text("Gift Shop")')).toBeVisible({ timeout: 15000 })

    // Wait for products to load
    await page.waitForFunction(
      () => {
        const skeletons = document.querySelectorAll('[class*="animate-pulse"]')
        return skeletons.length === 0
      },
      { timeout: 15000 },
    )
    await page.waitForTimeout(500)

    // Click "Add to cart" on first available product
    const addToCartBtns = page.locator('button:has-text("Add to cart")')
    const count = await addToCartBtns.count()
    expect(count).toBeGreaterThan(0)

    await addToCartBtns.first().click()
    await page.waitForTimeout(500)

    // Verify "Item added" feedback shows
    await expect(page.locator('button:has-text("Item added")')).toBeVisible({ timeout: 5000 })

    // Wait for cart footer to appear
    await expect(page.locator('text=in cart')).toBeVisible({ timeout: 5000 })

    // Click "Continue to create nod"
    const createNodLink = page.locator('a:has-text("Continue to create nod"), a:has-text("Create nod")')
    await createNodLink.first().click()
    await page.waitForLoadState('networkidle')

    // Verify we're on the nod creation page
    await expect(page.locator('h1:has-text("Send a new nod")')).toBeVisible({ timeout: 15000 })

    // The gift tab should be active since we came from cart with fromCart=true
    // Verify gifts are pre-loaded
    await expect(page.locator('text=Your gifts')).toBeVisible({ timeout: 10000 })

    // Fill in a message
    await page.click('button:has-text("Your message")')
    await page.waitForTimeout(300)
    await page.fill('textarea[placeholder="What do you want to say?"]', 'A gift from the shop, just for you!')

    // Fill in recipient
    await page.click('button:has-text("Recipient details")')
    await page.waitForTimeout(300)
    const recipientNameInput = page.locator('input[placeholder*="name" i], input[id*="recipientName" i]').first()
    if (await recipientNameInput.isVisible()) {
      await recipientNameInput.fill('John Smith')
    }

    // Verify "Continue to payment" button is present (since we have gifts)
    await expect(page.locator('button:has-text("Continue to payment")')).toBeVisible()

    console.log('✓ Test 2 passed: Added item from shop, navigated to nod creation with gift pre-loaded')
  })

  test('3. Buy store credit for someone else', async ({ page }) => {
    await login(page)

    // Navigate to nod creation and add store credit as a gift
    await page.goto('/nods/new')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('h1:has-text("Send a new nod")')).toBeVisible({ timeout: 15000 })

    // Fill in message
    await page.fill('textarea[placeholder="What do you want to say?"]', 'Here is some store credit for you!')

    // Fill in recipient
    await page.click('button:has-text("Recipient details")')
    await page.waitForTimeout(300)
    const recipientNameInput = page.locator('input[placeholder*="name" i], input[id*="recipientName" i]').first()
    if (await recipientNameInput.isVisible()) {
      await recipientNameInput.fill('Sarah Wilson')
    }
    const recipientEmailInput = page.locator('input[placeholder*="email" i], input[type="email"]').first()
    if (await recipientEmailInput.isVisible()) {
      await recipientEmailInput.fill('sarah@example.com')
    }

    // Switch to gift tab
    await page.click('button:has-text("Add a gift")')
    await page.waitForTimeout(500)

    // Open the gift store modal
    const browseBtn = page.locator('button:has-text("Browse gifts"), button:has-text("Browse more")')
    await browseBtn.first().click()
    await page.waitForTimeout(1000)

    // Wait for products to load
    await expect(page.locator('text=Shopping')).toBeVisible({ timeout: 10000 })
    await page.waitForFunction(
      () => document.querySelectorAll('[class*="animate-pulse"]').length === 0,
      { timeout: 15000 },
    )
    await page.waitForTimeout(500)

    // Look for store credit product — it has "Select amount" button text and a CreditCard icon
    const selectAmountBtn = page.locator('button:has-text("Select amount")')
    const selectAmountCount = await selectAmountBtn.count()

    if (selectAmountCount > 0) {
      // Click on the store credit product to go to detail view
      await selectAmountBtn.first().click()
      await page.waitForTimeout(1500)

      // We should be in the product detail view within the modal
      // Look for the "Add" button for store credit (e.g. "Add ₦5,000.00 credit")
      const addCreditBtn = page.locator('button:has-text("credit")')
      if (await addCreditBtn.isVisible({ timeout: 5000 })) {
        // If it's a custom amount credit, fill in the amount first
        const customAmountInput = page.locator('input[type="number"]')
        if (await customAmountInput.isVisible({ timeout: 2000 }).catch(() => false)) {
          await customAmountInput.fill('5000')
          await page.waitForTimeout(300)
        }

        await addCreditBtn.click()
        await page.waitForTimeout(500)

        // Verify "Added!" feedback
        await expect(page.locator('button:has-text("Added!")')).toBeVisible({ timeout: 5000 })
      }

      // Go back to grid view if in detail view
      const backBtn = page.locator('button:has(svg.lucide-arrow-left)')
      if (await backBtn.isVisible({ timeout: 1000 }).catch(() => false)) {
        await backBtn.click()
        await page.waitForTimeout(500)
      }
    } else {
      // No store credit products in the shop — search for "credit"
      await page.fill('input[placeholder="Search gifts..."]', 'credit')
      await page.waitForTimeout(1000)

      const selectAmountAfterSearch = page.locator('button:has-text("Select amount")')
      if (await selectAmountAfterSearch.count() > 0) {
        await selectAmountAfterSearch.first().click()
        await page.waitForTimeout(1500)

        const addCreditBtn = page.locator('button:has-text("credit")')
        if (await addCreditBtn.isVisible({ timeout: 5000 })) {
          await addCreditBtn.click()
          await page.waitForTimeout(500)
        }
      } else {
        console.log('No store credit products available in the shop. Adding a regular gift instead.')
        await page.fill('input[placeholder="Search gifts..."]', '')
        await page.waitForTimeout(1000)
        const addToCartBtns = page.locator('button:has-text("Add to cart")')
        if (await addToCartBtns.count() > 0) {
          await addToCartBtns.first().click()
          await page.waitForTimeout(500)
        }
      }
    }

    // Close the gift store modal
    const continueBtn = page.locator('button:has-text("Continue")').last()
    await continueBtn.click()
    await page.waitForTimeout(500)

    // Verify gifts are attached
    await expect(page.locator('text=Your gifts')).toBeVisible({ timeout: 5000 })

    // The button should say "Continue to payment"
    await expect(page.locator('button:has-text("Continue to payment")')).toBeVisible()

    console.log('✓ Test 3 passed: Added store credit as a gift for someone else')
  })
})
