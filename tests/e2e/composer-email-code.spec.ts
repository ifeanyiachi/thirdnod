import { test, expect } from '@playwright/test'

// Guest writes a nod, taps Send, signs in with an emailed code (read from the
// dev-only /api/test/last-otp capture), and the nod sends with the draft intact.
// Creates a new user per run: run against the staging database, not production.

test.use({
  permissions: ['microphone'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
})

test('guest signs in with an email code at send and the draft survives', async ({ page }) => {
  test.setTimeout(300_000)
  const email = `e2e-otp-${Date.now()}@example.com`
  const message = 'You made this week so much lighter. Thank you for everything you do.'

  // The dev server sometimes fails to hydrate; reload until typing reaches React
  // (the card's character counter appears).
  const textbox = page.getByRole('textbox', { name: 'Your message' })
  await page.goto('/nods/new', { waitUntil: 'domcontentloaded' })
  await expect(async () => {
    await textbox.fill(message)
    try {
      await expect(page.getByText(`${message.length} / 3,000`)).toBeVisible({ timeout: 5_000 })
    } catch (err) {
      await page.reload({ waitUntil: 'domcontentloaded' })
      throw err
    }
  }).toPass({ timeout: 120_000 })

  // Voice note (fake mic): recording starts when the tool opens (the Voice
  // sheet on mobile, the panel popover on desktop). Record a couple of seconds.
  const voiceTool = page.getByRole('button', { name: 'Voice', exact: true })
  if (await voiceTool.isVisible()) await voiceTool.click()
  else await page.getByRole('button', { name: 'Record a voice note' }).click()
  const stop = page.getByRole('button', { name: 'Stop recording' })
  await expect(stop).toBeVisible({ timeout: 15_000 })
  await page.waitForTimeout(2000)
  await stop.click()
  await expect(page.getByRole('button', { name: 'Play voice message' })).toBeVisible()
  await page.getByRole('button', { name: 'Use it' }).click()
  await expect(page.getByText(/^Voice message/)).toBeVisible()

  await page.getByRole('textbox', { name: 'Who is this nod for?' }).fill('Jane Doe')

  // Mobile: Send opens "How should Jane get it?". Desktop: the panel already shows it.
  const openDelivery = page.getByRole('button', { name: 'Send to Jane' })
  if (await openDelivery.isVisible()) await openDelivery.click()
  await page.getByLabel(/^Email/).fill('jane.e2e@example.com')
  await page.getByRole('button', { name: 'Send nod' }).click()

  // Email step
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Sign in to send your nod')).toBeVisible()
  await dialog.getByLabel('Email').fill(email)
  await dialog.getByRole('button', { name: 'Email me a code' }).click()

  // Code step: read the code from the dev capture.
  await expect(dialog.getByText('Check your email')).toBeVisible({ timeout: 20_000 })
  let otp = ''
  await expect(async () => {
    const res = await page.request.get(`/api/test/last-otp?email=${encodeURIComponent(email)}`)
    expect(res.ok()).toBe(true)
    otp = ((await res.json()) as { otp: string }).otp
  }).toPass({ timeout: 10_000 })

  // A wrong code shows a clear error and keeps the step.
  const wrong = otp === '000000' ? '111111' : '000000'
  await dialog.getByLabel('Code').fill(wrong)
  await expect(dialog.getByRole('alert')).toContainText("That code isn't right")

  await dialog.getByLabel('Code').fill(otp)

  // New account: name step, then the pending send runs.
  await expect(dialog.getByLabel('Your name, shown on your nods')).toBeVisible({ timeout: 20_000 })
  await dialog.getByLabel('Your name, shown on your nods').fill('E2E Sender')
  await dialog.getByRole('button', { name: 'Send my nod' }).click()

  // Sent without a reload (no gift, so no confirm step): the publish carried the
  // in-memory message and voice note, and the sent screen lists what happened.
  // It reports the real email result: CI has no mail server, so there it asks to share the link.
  const sent = page.getByRole('dialog')
  const emailed = sent.getByText('Emailed to jane.e2e@example.com')
  const notEmailed = sent.getByText('We couldn’t email jane.e2e@example.com')
  await expect(emailed.or(notEmailed)).toBeVisible({ timeout: 30_000 })
  const title = (await emailed.isVisible()) ? 'Sent to Jane' : 'Your nod is ready for Jane'
  await expect(sent.getByRole('heading', { name: title })).toBeVisible()
  await expect(page.getByText('Jane Doe saved to your contacts')).toBeVisible()
})
