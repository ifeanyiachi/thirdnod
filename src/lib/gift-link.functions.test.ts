import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-start', () => ({
  createServerOnlyFn: (fn: unknown) => fn,
  createServerFn: () => {
    const builder = {
      inputValidator: () => builder,
      handler: (handler: unknown) => handler,
    }
    return builder
  },
}))
vi.mock('./auth.functions', () => ({ ensureSession: vi.fn() }))
vi.mock('./db', () => ({ db: {} }))
vi.mock('./db/schema', () => ({
  giftLinks: {},
  orders: {},
  orderItems: {},
  products: {},
  productImages: {},
  users: {},
  platformSettings: {},
}))

import { hashClaimPassword, verifyClaimPassword } from './gift-link.functions'

describe('gift claim password protection', () => {
  it('uses an asynchronous scrypt hash and verifies only the matching password', async () => {
    const hash = await hashClaimPassword('phase1-password')

    expect(hash.startsWith('scrypt$16384$8$1$')).toBe(true)
    await expect(verifyClaimPassword('phase1-password', hash)).resolves.toBe(true)
    await expect(verifyClaimPassword('wrong-password', hash)).resolves.toBe(false)
  })

  it('keeps legacy SHA-256 gift links claimable', async () => {
    const legacyHash = createHash('sha256').update('legacy-password').digest('hex')

    await expect(verifyClaimPassword('legacy-password', legacyHash)).resolves.toBe(true)
    await expect(verifyClaimPassword('wrong-password', legacyHash)).resolves.toBe(false)
  })
})
