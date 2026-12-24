import { expect, test } from '@playwright/test'

test('text typed before the nod page finishes loading is kept', async ({ page }) => {
  // Hold back the page's scripts, as a slow connection would.
  let release = () => {}
  const released = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() === 'script') await released
    await route.continue()
  })

  await page.goto('/nods/new', { waitUntil: 'commit' })
  const name = page.getByLabel('Who is this nod for?')
  const message = page.getByLabel('Your message')
  await name.fill('Ada')
  await message.fill('Thank you for everything.')
  release()

  // The heading takes the name from the page's own state, so it only shows once that has it.
  await expect(page.getByRole('heading', { name: 'Send a nod to Ada' })).toBeVisible({ timeout: 20_000 })
  await expect(name).toHaveValue('Ada')
  await expect(message).toHaveValue('Thank you for everything.')
  await expect(page.getByText('25 / 3,000')).toBeVisible()
})
