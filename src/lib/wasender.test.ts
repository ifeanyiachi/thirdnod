import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getWhatsAppStatus, sendWhatsAppText, whatsAppEnabled } from './wasender'

const fetchMock = vi.fn()
const answer = (status: number, body: unknown) => fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }))

beforeEach(() => {
  vi.stubEnv('WASENDER_API_KEY', 'key')
  vi.stubGlobal('fetch', fetchMock)
  fetchMock.mockReset()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('sendWhatsAppText', () => {
  it('is off without a key', () => {
    expect(whatsAppEnabled()).toBe(true)
    vi.stubEnv('WASENDER_API_KEY', '')
    expect(whatsAppEnabled()).toBe(false)
  })

  it('posts the message and keeps its id', async () => {
    answer(200, { success: true, data: { msgId: 100000, status: 'in_progress' } })
    await expect(sendWhatsAppText('+2348035550142', 'Hi')).resolves.toEqual({ ok: true, messageId: '100000' })
    const [url, init] = fetchMock.mock.calls[0]!
    expect(url).toBe('https://www.wasenderapi.com/api/send-message')
    expect(init.headers.Authorization).toBe('Bearer key')
    expect(JSON.parse(init.body)).toEqual({ to: '+2348035550142', text: 'Hi' })
  })

  it('waits as long as a rate limit asks', async () => {
    answer(429, { message: 'Slow down', retry_after: 5 })
    await expect(sendWhatsAppText('+1', 'Hi')).resolves.toMatchObject({ ok: false, retryInMs: 5000 })
  })

  it('tries again when our number is disconnected or the provider is down', async () => {
    answer(400, { success: false, message: 'Your Whatsapp Session is not connected please connect your session first.' })
    await expect(sendWhatsAppText('+1', 'Hi')).resolves.toMatchObject({ ok: false, retryInMs: 600_000 })
    answer(503, {})
    await expect(sendWhatsAppText('+1', 'Hi')).resolves.toMatchObject({ ok: false, retryInMs: 60_000 })
  })

  it('never retries a lost answer or a refused message', async () => {
    fetchMock.mockRejectedValueOnce(new Error('timeout'))
    await expect(sendWhatsAppText('+1', 'Hi')).resolves.toMatchObject({ ok: false, retryInMs: null })
    answer(504, {})
    await expect(sendWhatsAppText('+1', 'Hi')).resolves.toMatchObject({ ok: false, retryInMs: null })
    answer(422, { success: false, message: 'Validation failed' })
    await expect(sendWhatsAppText('+1', 'Hi')).resolves.toMatchObject({ ok: false, retryInMs: null })
  })
})

describe('getWhatsAppStatus', () => {
  it('reads the status, and null when it can’t', async () => {
    answer(200, { success: true, data: { status: 3 } })
    await expect(getWhatsAppStatus('1')).resolves.toBe(3)
    answer(404, {})
    await expect(getWhatsAppStatus('1')).resolves.toBeNull()
  })
})
