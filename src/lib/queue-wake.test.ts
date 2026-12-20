import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { publish, verify, clientConfigs } = vi.hoisted(() => ({
  publish: vi.fn(),
  verify: vi.fn(),
  clientConfigs: [] as unknown[],
}))
vi.mock('@upstash/qstash', () => ({
  Client: class {
    constructor(config: unknown) {
      clientConfigs.push(config)
    }
    publish = publish
  },
  Receiver: class {
    verify = verify
  },
}))

import { bookQueueWake, verifyQueueWakeRequest } from './queue-wake'

const ENV = {
  APP_URL: 'https://thirdnod.com/',
  QSTASH_URL: 'https://qstash-us-east-1.upstash.io',
  QSTASH_TOKEN: 'token',
  QSTASH_CURRENT_SIGNING_KEY: 'current',
  QSTASH_NEXT_SIGNING_KEY: 'next',
}

describe('bookQueueWake', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    clientConfigs.length = 0
    for (const [key, value] of Object.entries(ENV)) vi.stubEnv(key, value)
  })
  afterEach(() => vi.unstubAllEnvs())

  it('books a signed GET to process-queue just after the run time', async () => {
    const runAt = new Date(Date.now() + 60_000)
    await bookQueueWake('event-1', runAt)

    expect(clientConfigs[0]).toEqual({ token: 'token', baseUrl: 'https://qstash-us-east-1.upstash.io' })
    expect(publish).toHaveBeenCalledWith({
      url: 'https://thirdnod.com/api/cron/process-queue',
      method: 'GET',
      notBefore: Math.ceil(runAt.getTime() / 1000) + 2,
      deduplicationId: 'event-1',
    })
  })

  it('does nothing without a QStash token', async () => {
    vi.stubEnv('QSTASH_TOKEN', '')
    await bookQueueWake('event-1', new Date())
    expect(publish).not.toHaveBeenCalled()
  })

  it('does nothing when the app runs locally', async () => {
    vi.stubEnv('APP_URL', 'http://localhost:3100')
    await bookQueueWake('event-1', new Date())
    expect(publish).not.toHaveBeenCalled()
  })

  it('leaves work due in more than 7 days to the hourly cron', async () => {
    await bookQueueWake('event-1', new Date(Date.now() + 8 * 24 * 60 * 60 * 1000))
    expect(publish).not.toHaveBeenCalled()
  })

  it('never throws when QStash fails', async () => {
    publish.mockRejectedValueOnce(new Error('quota'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(bookQueueWake('event-1', new Date())).resolves.toBeUndefined()
  })
})

describe('verifyQueueWakeRequest', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    for (const [key, value] of Object.entries(ENV)) vi.stubEnv(key, value)
  })
  afterEach(() => vi.unstubAllEnvs())

  const signed = () =>
    new Request('https://thirdnod.com/api/cron/process-queue', { headers: { 'upstash-signature': 'sig' } })

  it('accepts a signature for the process-queue URL', async () => {
    verify.mockResolvedValueOnce(true)
    await expect(verifyQueueWakeRequest(signed())).resolves.toBe(true)
    expect(verify).toHaveBeenCalledWith({
      signature: 'sig',
      body: '',
      url: 'https://thirdnod.com/api/cron/process-queue',
    })
  })

  it('rejects a request with no signature', async () => {
    await expect(verifyQueueWakeRequest(new Request('https://thirdnod.com/api/cron/process-queue'))).resolves.toBe(false)
    expect(verify).not.toHaveBeenCalled()
  })

  it('rejects an invalid signature', async () => {
    verify.mockRejectedValueOnce(new Error('invalid signature'))
    await expect(verifyQueueWakeRequest(signed())).resolves.toBe(false)
  })

  it('rejects everything when signing keys are missing', async () => {
    vi.stubEnv('QSTASH_NEXT_SIGNING_KEY', '')
    await expect(verifyQueueWakeRequest(signed())).resolves.toBe(false)
  })
})
