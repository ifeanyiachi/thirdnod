import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { processOutboxQueue, processNotificationDeliveries } = vi.hoisted(() => ({
  processOutboxQueue: vi.fn(),
  processNotificationDeliveries: vi.fn(),
}))
vi.mock('./outbox-handlers', () => ({}))
vi.mock('./outbox', () => ({ processOutboxQueue }))
vi.mock('./notification-worker', () => ({ processNotificationDeliveries }))

import { kickQueue } from './queue-kick'

const VERCEL_REQUEST_CONTEXT = Symbol.for('@vercel/request-context')
const globals = globalThis as Record<symbol, unknown>

describe('kickQueue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    processOutboxQueue.mockResolvedValue({ processed: 0 })
    processNotificationDeliveries.mockResolvedValue({ delivered: 0 })
  })
  afterEach(() => {
    delete globals[VERCEL_REQUEST_CONTEXT]
  })

  it('registers the work with Vercel waitUntil and drains outbox, then notifications', async () => {
    let registered: Promise<unknown> | undefined
    globals[VERCEL_REQUEST_CONTEXT] = { get: () => ({ waitUntil: (p: Promise<unknown>) => (registered = p) }) }

    kickQueue()
    expect(registered).toBeDefined()
    await registered

    expect(processOutboxQueue).toHaveBeenCalledTimes(1)
    expect(processNotificationDeliveries).toHaveBeenCalledTimes(1)
    expect(processOutboxQueue.mock.invocationCallOrder[0]).toBeLessThan(
      processNotificationDeliveries.mock.invocationCallOrder[0]!,
    )
  })

  it('runs without a Vercel request context (node-server)', async () => {
    kickQueue()
    await vi.waitFor(() => expect(processNotificationDeliveries).toHaveBeenCalledTimes(1))
  })

  it('folds kicks made during a run into one more run', async () => {
    let release!: () => void
    processOutboxQueue.mockImplementationOnce(() => new Promise((resolve) => (release = () => resolve({}))))
    let registered: Promise<unknown> | undefined
    globals[VERCEL_REQUEST_CONTEXT] = { get: () => ({ waitUntil: (p: Promise<unknown>) => (registered ??= p) }) }

    kickQueue()
    await vi.waitFor(() => expect(processOutboxQueue).toHaveBeenCalledTimes(1))
    kickQueue()
    kickQueue()
    release()
    await registered

    expect(processOutboxQueue).toHaveBeenCalledTimes(2)
  })

  it('never throws into the caller', async () => {
    processOutboxQueue.mockRejectedValueOnce(new Error('db down'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    let registered: Promise<unknown> | undefined
    globals[VERCEL_REQUEST_CONTEXT] = { get: () => ({ waitUntil: (p: Promise<unknown>) => (registered = p) }) }

    expect(() => kickQueue()).not.toThrow()
    await expect(registered).resolves.toBeUndefined()
    expect(error).toHaveBeenCalledWith('[queue.kick]', expect.any(Error))
  })
})
