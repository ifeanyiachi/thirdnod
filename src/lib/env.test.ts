import { afterEach, describe, expect, it, vi } from 'vitest'

const base = {
  DATABASE_URL: 'postgres://u:p@localhost/db',
  BETTER_AUTH_SECRET: 'x'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3100',
  R2_ACCOUNT_ID: 'a',
  R2_ACCESS_KEY_ID: 'a',
  R2_SECRET_ACCESS_KEY: 'a',
  R2_BUCKET: 'a',
  R2_PUBLIC_URL: 'http://localhost/r2',
  BACHS_API_KEY: 'sk_x',
  BACHS_WEBHOOK_SECRET: 'x',
  ADMIN_PAYMENT_API_SECRET: 'x'.repeat(32),
  ENCRYPTION_KEY: '0'.repeat(64),
  APP_URL: 'http://localhost:3100',
  CRON_SECRET: 'x'.repeat(32),
}

/** env.ts checks the real environment as it loads, so give it a complete one. */
async function load() {
  for (const [key, value] of Object.entries(base)) vi.stubEnv(key, value)
  return (await import('./env')).parseEnv
}

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('parseEnv', () => {
  it('treats a built server as production when NODE_ENV is missing', async () => {
    const parseEnv = await load()
    vi.stubEnv('PROD', true)
    expect(parseEnv({ ...base, VERCEL: '1' }).NODE_ENV).toBe('production')
  })

  it('treats anything else without NODE_ENV as development', async () => {
    const parseEnv = await load()
    expect(parseEnv(base).NODE_ENV).toBe('development')
  })

  it('needs CLIENT_IP_HEADER in production outside Vercel', async () => {
    const parseEnv = await load()
    const production = { ...base, NODE_ENV: 'production' }
    expect(() => parseEnv(production)).toThrow(/CLIENT_IP_HEADER/)
    expect(parseEnv({ ...production, CLIENT_IP_HEADER: 'cf-connecting-ip' }).NODE_ENV).toBe('production')
    expect(parseEnv({ ...production, VERCEL_ENV: 'production' }).NODE_ENV).toBe('production')
  })
})
