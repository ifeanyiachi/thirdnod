import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { neon } from '@neondatabase/serverless'
import { chromium, type Browser } from '@playwright/test'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')

const appUrl = (process.env.NODNEW_APP_URL ?? 'http://127.0.0.1:3101').replace(/\/$/, '')
const adminUrl = (process.env.NODNEW_ADMIN_URL ?? 'http://127.0.0.1:3109').replace(/\/$/, '')
const outputDir = resolve(process.env.NODNEW_SCREENSHOT_DIR ?? 'docs/evidence/nodnew-phase0-screenshots')
const email = process.env.E2E_EMAIL ?? 'ify950@gmail.com'
const password = process.env.E2E_PASSWORD ?? 'password'
const sql = neon(databaseUrl)

const [nodTarget] = await sql`
  SELECT id
  FROM nods
  WHERE status = 'published'
  ORDER BY published_at DESC NULLS LAST, created_at DESC
  LIMIT 1
`
const [groupTarget] = await sql`
  SELECT invite_code
  FROM group_nods
  WHERE status NOT IN ('deleted', 'published')
  ORDER BY created_at DESC
  LIMIT 1
`
const [profileTarget] = await sql`
  SELECT username
  FROM users
  WHERE username IS NOT NULL
    AND deleted_at IS NULL
  ORDER BY created_at DESC
  LIMIT 1
`

if (!nodTarget?.id) throw new Error('No published nod is available in staging')
if (!groupTarget?.invite_code) throw new Error('No draft group invite is available in staging')
if (!profileTarget?.username) throw new Error('No public profile is available in staging')

console.log('Targets resolved')
await mkdir(outputDir, { recursive: true })

const browser = await chromium.launch({ headless: true })
console.log('Browser launched')
const results: Array<Record<string, unknown>> = []

async function capturePage(
  browserInstance: Browser,
  name: string,
  url: string,
  options: { login?: boolean; admin?: boolean } = {},
) {
  const baseUrl = options.admin ? adminUrl : appUrl
  for (const width of [390, 1280]) {
    const context = await browserInstance.newContext({ viewport: { width, height: 900 } })
    const page = await context.newPage()
    page.setDefaultTimeout(8_000)
    let finalUrl: string
    let error: string | null = null
    try {
      console.log(`Capturing ${name} at ${width}px`)
      if (options.login) {
        await page.goto(`${baseUrl}/login`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
        await page.waitForTimeout(1_000)
        await page.locator('#email').fill(email)
        await page.locator('#password').fill(password)
        await page.locator('button[type="submit"]').click()
        await page.waitForTimeout(1_000)
      }
      await page.goto(`${baseUrl}${url}`, { waitUntil: 'domcontentloaded', timeout: 15_000 })
      await page.waitForTimeout(1_500)
      await page.screenshot({
        path: resolve(outputDir, `${name}-${width}.png`),
        fullPage: true,
      })
      finalUrl = page.url()
    } catch (captureError) {
      error = captureError instanceof Error ? captureError.message : String(captureError)
      finalUrl = page.url()
    }
    results.push({ name, width, requestedUrl: `${baseUrl}${url}`, finalUrl, error })
    await context.close()
  }
}

await capturePage(browser, 'creator', '/nods/new', { login: true })
await capturePage(browser, 'group-contributor', `/group/${groupTarget.invite_code}/contribute`)
await capturePage(browser, 'public-nod', `/n/${nodTarget.id}`)
await capturePage(browser, 'wall', '/wall')
await capturePage(browser, 'profile', `/u/${profileTarget.username}`)
await capturePage(browser, 'admin-content', '/content', { login: true, admin: true })

const ogResponse = await (await browser.newContext()).request.get(`${appUrl}/api/og/${nodTarget.id}`)
const ogBody = await ogResponse.body()
const ogIsImage = (ogResponse.headers()['content-type'] ?? '').startsWith('image/')
const ogPath = resolve(outputDir, ogIsImage ? 'og.png' : 'og-response.txt')
await writeFile(ogPath, ogBody)

const manifest = {
  capturedAt: new Date().toISOString(),
  appUrl,
  adminUrl,
  targets: {
    nodId: nodTarget.id,
    groupInviteCode: groupTarget.invite_code,
    profileUsername: profileTarget.username,
  },
  og: {
    status: ogResponse.status(),
    contentType: ogResponse.headers()['content-type'] ?? null,
    path: ogPath,
  },
  captures: results,
}
await writeFile(resolve(outputDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
await browser.close()
console.log(JSON.stringify(manifest, null, 2))
