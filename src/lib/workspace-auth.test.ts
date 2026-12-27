import { expect, it, vi } from 'vitest'

const noRows: unknown = new Proxy({}, {
  get: (_target, prop) => (prop === 'then' ? (resolve: (rows: unknown[]) => void) => resolve([]) : () => noRows),
})
vi.mock('./db', () => ({ db: { select: () => noRows } }))
vi.mock('./auth.functions', () => ({ ensureSession: () => Promise.resolve({ user: { id: 'u1' } }) }))

import { requireWorkspaceMember } from './workspace-auth'

it('a wrong workspace address fails only the request that asked', async () => {
  const unhandled = vi.fn()
  process.on('unhandledRejection', unhandled)
  await expect(requireWorkspaceMember('nope')).rejects.toThrow('Not a workspace member')
  await new Promise((resolve) => setTimeout(resolve, 20))
  process.off('unhandledRejection', unhandled)
  expect(unhandled).not.toHaveBeenCalled()
})
