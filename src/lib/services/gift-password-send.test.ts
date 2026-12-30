import { beforeEach, expect, it, vi } from 'vitest'

// Each awaited db query chain resolves to the next queued result, in call order.
const { results, writes, sendEmail, queueGiftPassword, rateLimit } = vi.hoisted(() => ({
  results: [] as unknown[],
  writes: [] as unknown[],
  sendEmail: vi.fn(),
  queueGiftPassword: vi.fn(),
  rateLimit: vi.fn(),
}))
vi.mock('../db', () => {
  const chain = (): unknown =>
    new Proxy({}, {
      get: (_target, prop) => {
        if (prop === 'values') return (values: unknown) => (writes.push(values), chain())
        if (prop !== 'then') return () => chain()
        const next = results.shift() ?? []
        return (resolve: (v: unknown) => void) => resolve(next)
      },
    })
  return { db: { select: chain, insert: chain } }
})
vi.mock('../email', () => ({ sendEmail }))
vi.mock('../nod-publish', () => ({ findNodEmailAddress: vi.fn((r: { email: string | null }) => Promise.resolve(r.email)) }))
vi.mock('../rate-limit', () => ({ rateLimit }))
vi.mock('./whatsapp-dispatch', () => ({ queueGiftPassword }))

import { loadPasswordSends, sendGiftPassword } from './gift-password-send'

const gift = {
  status: 'pending', expiresAt: new Date(Date.now() + 60_000), password: 'k7m4xq', orderStatus: 'confirmed', nodId: 'n1',
  senderName: 'Ada', recipientName: 'Jane', email: 'jane@example.com', recipientUserId: null,
}
const recipient = { nodId: 'n1', email: 'jane@example.com', recipientUserId: null, phone: '+234 803 555 0142' }
const delivery = (values = {}) => ({ nodId: 'n1', giftLinkId: null, channel: 'whatsapp', status: 'sent', awaitingReply: true, ...values })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  results.length = 0
  writes.length = 0
  rateLimit.mockResolvedValue({ ok: true })
})

it('emails the password without the link, and records it', async () => {
  results.push([gift])
  sendEmail.mockResolvedValue({ ok: true })
  await expect(sendGiftPassword('g1', 'u1', 'email')).resolves.toEqual({ via: 'email', state: 'sent' })
  const mail = sendEmail.mock.calls[0]![0]
  expect(mail).toMatchObject({ to: 'jane@example.com', text: expect.stringContaining('K7M-4XQ') })
  expect(mail.html + mail.text).not.toContain('/gift/')
  expect(writes).toEqual([expect.objectContaining({ giftLinkId: 'g1', channel: 'email', status: 'sent' })])
})

it('sends it on WhatsApp to the number the nod went to', async () => {
  results.push([gift], [recipient], [delivery()])
  queueGiftPassword.mockResolvedValue('waiting')
  await expect(sendGiftPassword('g1', 'u1', 'whatsapp')).resolves.toEqual({ via: 'whatsapp', state: 'waiting' })
  expect(queueGiftPassword).toHaveBeenCalledWith({ giftLinkId: 'g1', nodId: 'n1', phone: recipient.phone })
})

it('refuses someone else’s gift, one that is over, too many sends, and a number we can’t reach', async () => {
  await expect(sendGiftPassword('g1', 'u2', 'email')).rejects.toThrow('no password')
  for (const over of [{ status: 'claimed' }, { expiresAt: new Date(0) }, { orderStatus: 'refunded' }]) {
    results.push([{ ...gift, ...over }])
    await expect(sendGiftPassword('g1', 'u1', 'email')).rejects.toThrow('already been claimed or has expired')
  }
  results.push([gift])
  rateLimit.mockResolvedValueOnce({ ok: false })
  await expect(sendGiftPassword('g1', 'u1', 'email')).rejects.toThrow('several times today')
  results.push([gift], [recipient], [delivery({ status: 'failed' })])
  await expect(sendGiftPassword('g1', 'u1', 'whatsapp')).rejects.toThrow('can’t message them')
  expect(sendEmail).not.toHaveBeenCalled()
  expect(queueGiftPassword).not.toHaveBeenCalled()
})

it('does not say it was emailed when it wasn’t', async () => {
  results.push([gift])
  sendEmail.mockResolvedValue({ ok: false, error: 'down' })
  await expect(sendGiftPassword('g1', 'u1', 'email')).rejects.toThrow('couldn’t email')
  expect(writes).toHaveLength(0)
})

it('says where it can go and how the last one went', async () => {
  results.push([recipient], [delivery({ giftLinkId: 'g1', status: 'pending' }), delivery()])
  const sends = await loadPasswordSends([{ id: 'g1', nodId: 'n1' }, { id: 'g2', nodId: null }])
  expect(sends.get('g1')).toEqual({ whatsApp: recipient.phone, email: recipient.email, last: { via: 'whatsapp', state: 'waiting' }, linkOnWhatsApp: true })
  expect(sends.has('g2')).toBe(false)

  results.push([{ ...recipient, email: null, recipientUserId: 'u9' }], [])
  expect((await loadPasswordSends([{ id: 'g1', nodId: 'n1' }])).get('g1')).toEqual({ whatsApp: null, email: 'their account', last: null, linkOnWhatsApp: false })
})
