import { spawn, type ChildProcess } from 'node:child_process'
import { expect, type APIRequestContext } from '@playwright/test'

/**
 * Starts another copy of the built server for specs that need their own settings.
 * `undefined` leaves a variable unset.
 */
export function startServer(port: number, settings: Record<string, string | undefined>): ChildProcess {
  const origin = `http://localhost:${port}`
  const env: Record<string, string | undefined> = { ...process.env, PORT: String(port), APP_URL: origin, BETTER_AUTH_URL: origin, ...settings }
  for (const [name, value] of Object.entries(env)) if (value === undefined) delete env[name]
  return spawn(process.execPath, ['.output/server/index.mjs'], { env: env as NodeJS.ProcessEnv })
}

export async function waitUntilUp(api: APIRequestContext, status = 200) {
  await expect.poll(() => api.get('/api/v1/health').then((r) => r.status(), () => 0), { timeout: 20_000 }).toBe(status)
}
