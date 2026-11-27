import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'

const adminUrl = (process.env.NODNEW_ADMIN_URL ?? 'http://127.0.0.1:3109').replace(/\/$/, '')
const outputDir = resolve(process.env.NODNEW_SCREENSHOT_DIR ?? 'docs/evidence/nodnew-phase0-screenshots')
const email = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const password = process.env.E2E_PASSWORD ?? 'password'

await mkdir(outputDir, { recursive: true })
const browser = await chromium.launch({ headless: true })
const captures: Array<Record<string, unknown>> = []

for (const width of [390, 1280]) {
  const context = await browser.newContext({ viewport: { width, height: 900 } })
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  let finalUrl: string
  let error: string | null = null
  try {
    await page.goto(`${adminUrl}/login`, { waitUntil: 'commit', timeout: 60_000 })
    await page.locator('#email').waitFor({ state: 'visible', timeout: 60_000 })
    await page.waitForTimeout(5_000)
    await page.locator('#email').fill(email)
    await page.locator('#password').fill(password)
    await page.locator('button[type="submit"]').click()
    await page.waitForTimeout(2_000)
    await page.goto(`${adminUrl}/content`, { waitUntil: 'commit', timeout: 60_000 })
    await page.waitForTimeout(2_000)
    await page.screenshot({
      path: resolve(outputDir, `admin-content-${width}.png`),
      fullPage: true,
    })
    finalUrl = page.url()
  } catch (captureError) {
    error = captureError instanceof Error ? captureError.message : String(captureError)
    finalUrl = page.url()
  }
  captures.push({ width, finalUrl, error })
  await context.close()
}

const manifestPath = resolve(outputDir, 'admin-manifest.json')
await writeFile(manifestPath, `${JSON.stringify({ capturedAt: new Date().toISOString(), adminUrl, captures }, null, 2)}\n`, 'utf8')
await browser.close()
console.log(JSON.stringify({ adminUrl, captures }, null, 2))
