import { beforeEach, describe, expect, it, vi } from 'vitest'

// Each awaited db query chain resolves to the next queued result, in call order.
const { results, writes, sendWhatsAppText, getWhatsAppStatus, whatsAppEnabled, claimWhatsApp, bookQueueWake, findGiftForRecipient } = vi.hoisted(() => ({
  results: [] as unknown[],
  writes: [] as Record<string, unknown>[],
  sendWhatsAppText: vi.fn(),
  getWhatsAppStatus: vi.fn(),
  whatsAppEnabled: vi.fn(() => true),
  claimWhatsApp: vi.fn(() => Promise.resolve('ok')),
  bookQueueWake: vi.fn(),
  findGiftForRecipient: vi.fn(),
}))
vi.mock('../db', () => {
  const chain = (): unknown =>
    new Proxy({}, {
      get: (_target, prop) => {
        if (prop === 'then') {
          const next = results.shift() ?? []
          return (resolve: (v: unknown) => void) => resolve(next)
        }
        // A subquery inside sql``: not a query of its own.
        if (typeof prop === 'symbol' || prop === 'getSQL') return undefined
        if (prop === 'set' || prop === 'values') return (values: Record<string, unknown>) => (writes.push(values), chain())
        return () => chain()
      },
    })
  // Nothing reads what a delete returns, so it takes no queued result.
  return { db: { select: chain, update: chain, insert: chain, delete: () => ({ where: () => Promise.resolve() }) } }
})
vi.mock('../env', () => ({ env: { APP_URL: 'https://thirdnod.test', BETTER_AUTH_SECRET: 'x'.repeat(32) } }))
vi.mock('../wasender', () => ({ sendWhatsAppText, getWhatsAppStatus, whatsAppEnabled }))
vi.mock('../rate-limit', () => ({ rateLimit: vi.fn(() => Promise.resolve({ ok: true, remaining: 0, resetAfterMs: 6000 })) }))
vi.mock('../queue-wake', () => ({ bookQueueWake }))
vi.mock('./email-limits', () => ({ claimWhatsApp }))
vi.mock('./nod-gift', () => ({ findGiftForRecipient }))

import { checkWhatsAppDeliveries, handleWhatsAppReply, nodExcerpt, processWhatsAppDeliveries, queueGiftPassword, queueWhatsApp, recordWhatsAppOpen, whatsAppText } from './whatsapp-dispatch'

const PHONE = '+234 0803 555 0142'
const nodRow = { id: 'n1', slug: 'abc', from: 'Ada', recipientName: 'Jane', phone: PHONE, message: 'Happy birthday' }
const due = [{ id: 'd1' }]
const claimed = (attempts = 1, awaitingReply = false) => [{ id: 'd1', nodId: 'n1', groupNodId: null, attempts, phoneHash: 'h', awaitingReply }]

beforeEach(() => {
  vi.stubEnv('ENCRYPTION_KEY', 'a'.repeat(64))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  results.length = 0
  writes.length = 0
  vi.clearAllMocks()
  whatsAppEnabled.mockReturnValue(true)
  claimWhatsApp.mockResolvedValue('ok')
  findGiftForRecipient.mockResolvedValue(null)
})

describe('whatsAppText', () => {
  const nod = { recipientName: 'Jane', from: 'Ada', message: 'Happy birthday!', isGroup: false }

  it('asks first, with the excerpt and no link', () => {
    expect(whatsAppText({ ...nod, url: null })).toBe(
      'Hi Jane, Ada wrote something for you on Thirdnod.\n\n“Happy birthday!”\n\nReply YES to open it.\n\nThirdnod is where people send heartfelt messages and gifts to people they care about.',
    )
  })

  it('carries the link once they said YES', () => {
    const text = whatsAppText({ ...nod, url: 'https://thirdnod.test/n/abc' })
    expect(text).toContain('Open it here: https://thirdnod.test/n/abc')
    expect(text).toContain('Thirdnod is where people send heartfelt messages')
  })

  it('offers the rest of a nod that was cut short', () => {
    const long = { ...nod, message: 'wonderful '.repeat(40) }
    expect(whatsAppText({ ...long, url: null })).toContain('…”\n\nReply YES to read the rest.')
    expect(whatsAppText({ ...long, url: 'https://thirdnod.test/n/abc' })).toContain('Read the rest here: https://thirdnod.test/n/abc')
  })

  it('has no excerpt for a group nod', () => {
    expect(whatsAppText({ recipientName: 'Jane', from: 'Ada', url: null, isGroup: true })).toBe(
      'Hi Jane, Ada and others signed a card for you on Thirdnod.\n\nReply YES to open it.\n\nThirdnod is where people send heartfelt messages and gifts to people they care about.',
    )
  })

  it('says there is a gift, and holds its claim link back until the YES', () => {
    const gift = { kind: 'claim' as const, url: 'https://thirdnod.test/gift/tok', needsAddress: true, passwordComing: false }
    const ask = whatsAppText({ ...nod, gift, url: null })
    expect(ask).toContain('Hi Jane, Ada wrote something for you and sent you a gift on Thirdnod.')
    expect(ask).toContain('Reply YES to open it and claim your gift.')
    expect(ask).not.toContain('http')

    const text = whatsAppText({ ...nod, gift, url: 'https://thirdnod.test/n/abc' })
    expect(text).toContain('Open it here: https://thirdnod.test/n/abc\n\nClaim your gift and add your delivery address here: https://thirdnod.test/gift/tok\n')
    expect(text).toContain('You’ll need its password. If you don’t get it, ask Ada.')
    expect(whatsAppText({ ...nod, gift: { ...gift, passwordComing: true }, url: 'https://x.test' })).toContain('We’re sending you its password separately.')
    expect(whatsAppText({ ...nod, gift: { ...gift, needsAddress: false }, url: 'https://x.test' })).toContain('Claim your gift here: ')
  })

  it('has nothing to claim when the sender gave the address', () => {
    for (const url of [null, 'https://thirdnod.test/n/abc']) {
      const text = whatsAppText({ ...nod, gift: { kind: 'delivery' }, url })
      expect(text).toContain('sent you a gift on Thirdnod.')
      expect(text).toContain('Your gift will be delivered to you.')
      expect(text).not.toContain('laim')
    }
  })

  it('mentions the gift inside a group card', () => {
    expect(whatsAppText({ recipientName: 'Jane', from: 'Ada', gift: { kind: 'inside' }, url: null, isGroup: true })).toContain(
      'Hi Jane, Ada and others signed a card for you and sent you a gift on Thirdnod.\n\nReply YES to open it.\n',
    )
  })

  it('breaks up links typed in names and messages', () => {
    const text = whatsAppText({ ...nod, recipientName: 'https://evil.test', message: 'Win at https://bad.test/x now', url: null })
    expect(text).not.toMatch(/evil\.test|bad\.test|https:/)
  })
})

describe('nodExcerpt', () => {
  it('puts it on one line without tags', () => {
    expect(nodExcerpt('<p>Hello\n\nyou</p>')).toBe('Hello you')
  })

  it('cuts long nods at a whole word', () => {
    const excerpt = nodExcerpt('wonderful '.repeat(40))
    expect(excerpt).toMatch(/wonderful…$/)
    expect(excerpt.length).toBeLessThanOrEqual(121)
  })

  it('never splits an emoji', () => {
    expect(nodExcerpt('🎂'.repeat(200))).toBe(`${'🎂'.repeat(120)}…`)
  })
})

describe('queueWhatsApp', () => {
  it('does nothing when it is off or there is no number', async () => {
    await expect(queueWhatsApp({ nodId: 'n1' }, { phone: null, senderId: 'u1' })).resolves.toBeNull()
    whatsAppEnabled.mockReturnValue(false)
    await expect(queueWhatsApp({ nodId: 'n1' }, { phone: PHONE, senderId: 'u1' })).resolves.toBeNull()
    expect(writes).toHaveLength(0)
  })

  it('queues one message', async () => {
    await expect(queueWhatsApp({ nodId: 'n1' }, { phone: PHONE, senderId: 'u1' })).resolves.toBe('waiting')
    expect(writes[0]).toMatchObject({ nodId: 'n1', channel: 'whatsapp', status: 'pending', awaitingReply: true })
  })

  it('skips the question for someone who said YES before', async () => {
    results.push([], [{ phoneHash: 'h' }]) // opted out, opted in
    await expect(queueWhatsApp({ nodId: 'n1' }, { phone: PHONE, senderId: 'u1' })).resolves.toBe('sending')
    expect(writes[0]).toMatchObject({ awaitingReply: false })
  })

  it('refuses bad numbers, people who said STOP, and senders over their limit', async () => {
    await expect(queueWhatsApp({ nodId: 'n1' }, { phone: 'n/a', senderId: 'u1' })).resolves.toBe('failed')
    results.push([{ phoneHash: 'h' }])
    await expect(queueWhatsApp({ nodId: 'n1' }, { phone: PHONE, senderId: 'u1' })).resolves.toBe('failed')
    for (const limit of ['limited', 'number-limited']) {
      claimWhatsApp.mockResolvedValueOnce(limit)
      await expect(queueWhatsApp({ nodId: 'n1' }, { phone: PHONE, senderId: 'u1' })).resolves.toBe(limit)
    }
    expect(writes).toHaveLength(0)
  })

  it('leaves paid nods out of the limits', async () => {
    await expect(queueWhatsApp({ nodId: 'n1' }, { phone: PHONE, senderId: 'u1', paid: true })).resolves.toBe('waiting')
    expect(claimWhatsApp).not.toHaveBeenCalled()
  })
})

describe('processWhatsAppDeliveries', () => {
  it('sends a due message and plans a check on it', async () => {
    results.push(due, claimed(), [nodRow], [], undefined, [])
    sendWhatsAppText.mockResolvedValue({ ok: true, messageId: '77' })
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 1, failed: 0 })
    expect(sendWhatsAppText).toHaveBeenCalledWith('+2348035550142', expect.stringContaining('https://thirdnod.test/n/abc?w=1'))
    expect(writes.at(-1)).toMatchObject({ status: 'sent', providerMessageId: '77', runAt: expect.any(Date) })
  })

  it('asks without the link while waiting for a YES', async () => {
    results.push(due, claimed(1, true), [nodRow], [], [], undefined, [])
    sendWhatsAppText.mockResolvedValue({ ok: true, messageId: '77' })
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 1, failed: 0 })
    const text = sendWhatsAppText.mock.calls[0]![1]
    expect(text).toContain('“Happy birthday”')
    expect(text).toContain('Reply YES')
    expect(text).not.toContain('http')
  })

  it('holds a nod back when the number was just asked', async () => {
    results.push(due, claimed(1, true), [nodRow], [], [{ id: 'd0' }], undefined, [])
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 0, failed: 0 })
    expect(sendWhatsAppText).not.toHaveBeenCalled()
    expect(writes.at(-1)).toMatchObject({ attempts: 0 })
  })

  it('waits for a claim link that is still being made, but not for ever', async () => {
    findGiftForRecipient.mockResolvedValue({ kind: 'claim', url: null, needsAddress: true, passwordComing: false })
    const waiting = (createdAt: Date) => [{ ...claimed()[0], createdAt }]
    results.push(due, waiting(new Date()), [nodRow], [], undefined, [])
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 0, failed: 0 })
    expect(sendWhatsAppText).not.toHaveBeenCalled()
    expect(writes.at(-1)).toMatchObject({ attempts: 0, runAt: expect.any(Date) })
    expect(bookQueueWake).toHaveBeenCalledTimes(1)

    results.push(due, waiting(new Date(Date.now() - 10 * 60_000)), [nodRow], [], undefined, [])
    sendWhatsAppText.mockResolvedValue({ ok: true, messageId: '77' })
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 1, failed: 0 })
    expect(sendWhatsAppText).toHaveBeenCalledWith('+2348035550142', expect.stringContaining('sent you a gift'))
  })

  it('does not message someone who said STOP while it waited', async () => {
    results.push(due, claimed(), [nodRow], [{ phoneHash: 'h' }], undefined, [])
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 0, failed: 1 })
    expect(sendWhatsAppText).not.toHaveBeenCalled()
  })

  it('puts a temporary failure back and stops there', async () => {
    results.push(due, claimed(2), [nodRow], [], undefined)
    sendWhatsAppText.mockResolvedValue({ ok: false, error: 'not connected', retryInMs: 600_000 })
    await processWhatsAppDeliveries()
    const retry = writes.at(-1)!
    expect(retry.status).toBeUndefined()
    expect((retry.runAt as Date).getTime()).toBeGreaterThan(Date.now() + 1_100_000)
    expect(bookQueueWake).toHaveBeenCalledTimes(1)
    expect(sendWhatsAppText).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['it may have been sent', 1, null],
    ['it ran out of tries', 6, 60_000],
  ])('gives up when %s', async (_why, attempts, retryInMs) => {
    results.push(due, claimed(attempts), [nodRow], [], undefined, [])
    sendWhatsAppText.mockResolvedValue({ ok: false, error: 'x', retryInMs })
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 0, failed: 1 })
    expect(writes.at(-1)).toMatchObject({ status: 'failed', runAt: null })
  })
})

describe('a gift’s password', () => {
  const gift = { giftLinkId: 'g1', nodId: 'n1', phone: PHONE }

  it('waits with the nod for a YES, without asking again', async () => {
    await expect(queueGiftPassword(gift)).resolves.toBe('waiting')
    expect(writes).toHaveLength(1)
    expect(writes[0]).toMatchObject({ giftLinkId: 'g1', awaitingReply: true, runAt: null })
    expect(sendWhatsAppText).not.toHaveBeenCalled()
  })

  it('goes out at once to someone who said YES before, and never after a STOP', async () => {
    results.push([], [{ phoneHash: 'h' }]) // opted out, opted in
    await expect(queueGiftPassword(gift)).resolves.toBe('sending')
    expect(writes[0]).toMatchObject({ awaitingReply: false, runAt: expect.any(Date) })
    writes.length = 0
    results.length = 0
    results.push([{ phoneHash: 'h' }])
    await expect(queueGiftPassword(gift)).resolves.toBe('failed')
    expect(writes).toHaveLength(0)
  })

  it('is sent on its own, with no link', async () => {
    const row = [{ ...claimed()[0], giftLinkId: 'g1' }]
    results.push(due, row, [{ password: 'k7m4xq', from: 'Ada', recipientName: 'Jane', phone: PHONE }], [], undefined, [])
    sendWhatsAppText.mockResolvedValue({ ok: true, messageId: '77' })
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 1, failed: 0 })
    const text = sendWhatsAppText.mock.calls[0]![1]
    expect(text).toContain('Hi Jane, here’s the password for the gift Ada sent you on Thirdnod:\n\n*K7M-4XQ*')
    expect(text).not.toContain('http')
  })

  it('is not sent once the gift is claimed', async () => {
    results.push(due, [{ ...claimed()[0], giftLinkId: 'g1' }], [], undefined, [])
    await expect(processWhatsAppDeliveries()).resolves.toEqual({ sent: 0, failed: 1 })
    expect(sendWhatsAppText).not.toHaveBeenCalled()
  })
})

describe('checkWhatsAppDeliveries', () => {
  it('records what became of sent messages', async () => {
    const row = (id: string) => ({ id, messageId: id, createdAt: new Date() })
    results.push(undefined, [row('1'), row('2'), row('3')])
    getWhatsAppStatus.mockResolvedValueOnce(0).mockResolvedValueOnce(4).mockResolvedValueOnce(2)
    await expect(checkWhatsAppDeliveries()).resolves.toEqual({ delivered: 1, failed: 1 })
    expect(writes.slice(1).map((w) => w.status)).toEqual(['failed', 'delivered', undefined])
    expect(writes[2]).toMatchObject({ deliveredAt: expect.any(Date), readAt: expect.any(Date), runAt: null })
    expect(writes.at(-1)!.runAt).toBeInstanceOf(Date)
  })

  it('keeps asking about a delivered message until it is read', async () => {
    const deliveredAt = new Date(Date.now() - 60_000)
    results.push(undefined, [{ id: '1', messageId: '1', createdAt: new Date(), deliveredAt }])
    getWhatsAppStatus.mockResolvedValueOnce(3)
    await expect(checkWhatsAppDeliveries()).resolves.toEqual({ delivered: 0, failed: 0 })
    expect(writes[1]).toMatchObject({ status: 'delivered', deliveredAt, runAt: expect.any(Date) })
    expect(writes[1]).not.toHaveProperty('readAt')
  })
})

describe('recordWhatsAppOpen', () => {
  it('records an open by the recipient, signed in or not', async () => {
    await recordWhatsAppOpen({ nodId: 'n1' }, null)
    results.push([{ id: 'sender' }])
    await recordWhatsAppOpen({ nodId: 'n1' }, 'someone-else')
    expect(writes).toHaveLength(2)
    expect(writes[0]).toMatchObject({ status: 'delivered', openedAt: expect.any(Date), runAt: null })
  })

  it('does not count the sender', async () => {
    results.push([{ id: 'sender' }])
    await recordWhatsAppOpen({ groupNodId: 'g1' }, 'sender')
    expect(writes).toHaveLength(0)
  })
})

describe('handleWhatsAppReply', () => {
  it.each(['YES', 'yes please', ' Yeah!', 'y'])('sends the waiting links on "%s"', async (text) => {
    results.push([], [{ id: 'd1' }]) // opted out, released
    await handleWhatsAppReply('+2348035550142', text)
    expect(writes[0]).toMatchObject({ status: 'pending', awaitingReply: false, attempts: 0, repliedAt: expect.any(Date), runAt: expect.any(Date) })
    expect(writes[1]).toHaveProperty('phoneHash')
  })

  it('does not count a YES to nothing', async () => {
    results.push([], [])
    await handleWhatsAppReply('+2348035550142', 'yes')
    expect(writes).toHaveLength(1)
  })

  it('stops for good on STOP', async () => {
    await handleWhatsAppReply('+2348035550142', 'Stop.')
    expect(writes[0]).toHaveProperty('phoneHash')
    expect(writes[1]).toMatchObject({ status: 'failed', awaitingReply: false })
    writes.length = 0
    results.push([{ phoneHash: 'h' }])
    await handleWhatsAppReply('+2348035550142', 'yes')
    expect(writes).toHaveLength(0)
  })

  it.each(['yesterday was fun', 'who is this?', ''])('ignores "%s"', async (text) => {
    await handleWhatsAppReply('+2348035550142', text)
    expect(writes).toHaveLength(0)
  })
})
