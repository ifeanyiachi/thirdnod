/**
 * The built server as a VPS would run it: NODE_ENV not set, workspaces not switched on. Starts its
 * own copy, because the one the other specs use runs with NODE_ENV=test.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { expect, test, type APIRequestContext } from '@playwright/test'
import { callServerFn, canRun, createPerson, requestHeaders, type Person } from './call'

test.skip(!canRun, 'needs the local CI database (db.localtest.me)')
test.describe.configure({ mode: 'serial' })

const PORT = 3190
const origin = `http://localhost:${PORT}`

function start(extra: Record<string, string>) {
  const env: Record<string, string | undefined> = { ...process.env, PORT: String(PORT), APP_URL: origin, BETTER_AUTH_URL: origin }
  for (const name of ['NODE_ENV', 'WORKSPACES_ENABLED', 'CLIENT_IP_HEADER', 'VERCEL', 'VERCEL_ENV', 'VERCEL_REGION', 'VERCEL_DEPLOYMENT_ID']) delete env[name]
  return spawn(process.execPath, ['.output/server/index.mjs'], { env: { ...env, ...extra } as NodeJS.ProcessEnv })
}

let server: ChildProcess
let api: APIRequestContext
let person: Person

test.beforeAll(async ({ playwright }) => {
  server = start({ CLIENT_IP_HEADER: 'x-forwarded-for' })
  api = await playwright.request.newContext({ baseURL: origin })
  await expect.poll(() => api.get('/api/v1/health').then((r) => r.status(), () => 0), { timeout: 20_000 }).toBe(200)
  person = await createPerson('vps')
})

test.afterAll(async () => {
  await api?.dispose()
  server?.kill()
})

const call = (who: Person | null, file: string, name: string, options: Parameters<typeof callServerFn>[4] = {}) =>
  callServerFn(api, who, file, name, { ...options, origin })

test("sign-in codes can't be read back", async () => {
  await api.post('/api/auth/email-otp/send-verification-otp', {
    headers: requestHeaders(null, undefined, origin),
    data: { email: person.email, type: 'sign-in' },
  })
  const res = await api.get(`/api/test/last-otp?email=${encodeURIComponent(person.email)}`)
  expect(res.status()).toBe(404)
})

test('the personal product works', async () => {
  expect((await call(person, 'auth.functions.ts', 'getSession', { method: 'GET' })).result?.user?.id).toBe(person.id)
  expect((await call(person, 'dashboard.functions.ts', 'getDashboardData', { method: 'GET' })).error).toBeNull()
  const page = await api.get('/nods', { headers: { cookie: person.cookie } })
  expect(page.status()).toBe(200)
  const html = await page.text()
  expect(html).toContain(person.name)
  expect(html).not.toContain('Workspaces')
})

test('no workspace function answers', async () => {
  for (const [file, name, method, data] of [
    ['workspace.functions.ts', 'createWorkspace', 'POST', { name: 'Acme' }],
    ['workspace.functions.ts', 'getUserWorkspaces', 'GET', undefined],
    ['workspace-badges.functions.ts', 'getMemberStreak', 'GET', { memberId: person.id }],
    ['workspace-members.functions.ts', 'updateMemberProfile', 'POST', { slug: 'acme' }],
    ['workspace-invites.functions.ts', 'joinViaLink', 'POST', { token: 'x' }],
    ['teams.functions.ts', 'getTeams', 'GET', { slug: 'acme' }],
    ['departments.functions.ts', 'getDepartments', 'GET', { slug: 'acme' }],
  ] as const) {
    const res = await call(person, file, name, { method, data })
    expect(res.error, name).toBe('Workspaces are not available')
  }
})

test('workspace pages and API are closed', async () => {
  const cookie = { cookie: person.cookie }
  expect((await api.get(`/api/v1/workspaces/${person.id}/members`, { headers: cookie })).status()).toBe(404)
  for (const path of ['/open-workspace', '/workspace/acme/dashboard', '/card/abc']) {
    const res = await api.get(path, { headers: cookie, maxRedirects: 0 })
    expect(res.headers().location, path).toBe('/')
  }
})

test('other sites still can’t call server functions', async () => {
  const res = await callServerFn(api, person, 'cart.functions.ts', 'clearCart', { origin: 'https://evil.example' })
  expect(res.status).toBe(403)
  const noOrigin = await callServerFn(api, person, 'dashboard.functions.ts', 'getDashboardData', { method: 'GET', origin: 'https://evil.example' })
  expect(noOrigin.status).toBe(403)
})

test("it serves nothing until told which header holds the client's address", async () => {
  const other = start({ PORT: String(PORT + 1) })
  let output = ''
  other.stderr?.on('data', (chunk) => (output += chunk))
  other.stdout?.on('data', (chunk) => (output += chunk))
  try {
    // The settings are read on the first request.
    await expect
      .poll(() => api.get(`http://localhost:${PORT + 1}/api/v1/health`).then((r) => r.status(), () => 0), { timeout: 20_000 })
      .toBe(500)
    expect(output).toContain('CLIENT_IP_HEADER is required')
  } finally {
    other.kill()
  }
})
