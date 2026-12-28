import { beforeEach, describe, expect, it, vi } from 'vitest'

// Each awaited db query chain resolves to the next queued result, in call order.
const { results, updates } = vi.hoisted(() => ({ results: [] as unknown[], updates: [] as unknown[] }))
vi.mock('../db', () => {
  const chain = (): unknown =>
    new Proxy(
      {},
      {
        get: (_target, prop) => {
          if (prop === 'then') {
            const next = results.shift()
            return (resolve: (v: unknown) => void) => resolve(next)
          }
          if (prop === 'set') return (values: unknown) => (updates.push(values), chain())
          return () => chain()
        },
      },
    )
  return { db: { select: () => chain(), update: () => chain() } }
})
vi.mock('../db/schema', () => ({ groupNodContributors: {}, groupNods: {}, nodRecipients: {}, users: {} }))
vi.mock('./email-dispatch', () => ({
  deliverGroupNodEmail: vi.fn(() => Promise.resolve(true)),
  notifyContributorsOfPublish: vi.fn(() => Promise.resolve()),
}))

vi.mock('../recipient-link', () => ({ recipientLink: () => 'https://x.co/g/code' }))
vi.mock('./email-limits', () => ({ claimEmail: vi.fn(() => Promise.resolve(true)) }))

import { sendScheduledGroup } from './group-send'
import { claimEmail } from './email-limits'
import { deliverGroupNodEmail, notifyContributorsOfPublish } from './email-dispatch'

describe('sendScheduledGroup', () => {
  beforeEach(() => {
    results.length = 0
    updates.length = 0
    vi.clearAllMocks()
  })

  it('sends a due draft card by email', async () => {
    results.push(
      [{ id: 'g1', organizerName: 'Ada' }], // due draft
      [{ value: 2 }], // sendable cards
      [{ id: 'g1' }], // publish claim
      [{ recipientName: 'Sam', email: 'sam@example.com' }], // recipient
    )
    await expect(sendScheduledGroup('g1')).resolves.toBe('sent')
    expect(deliverGroupNodEmail).toHaveBeenCalledWith('g1', 'https://x.co/g/code', 'sam@example.com', 'Sam', 'Ada')
  })

  it('waits for the emails before finishing', async () => {
    results.push(
      [{ id: 'g1', organizerName: 'Ada' }],
      [{ value: 2 }],
      [{ id: 'g1' }],
      [{ recipientName: 'Sam', email: 'sam@example.com' }],
    )
    const finished: string[] = []
    const slowly = (name: string) => () =>
      new Promise<boolean>((resolve) => setTimeout(() => (finished.push(name), resolve(true)), 5))
    vi.mocked(deliverGroupNodEmail).mockImplementationOnce(slowly('recipient'))
    vi.mocked(notifyContributorsOfPublish).mockImplementationOnce(async () => void (await slowly('contributors')()))
    await sendScheduledGroup('g1')
    expect(finished.sort()).toEqual(['contributors', 'recipient'])
  })

  it('leaves the card scheduled when the organizer is over their email limit', async () => {
    results.push([{ id: 'g1', organizerId: 'u1', organizerName: 'Ada', recipientEmail: 'sam@example.com' }], [{ value: 2 }])
    vi.mocked(claimEmail).mockResolvedValueOnce(false)
    await expect(sendScheduledGroup('g1')).resolves.toBe('skipped')
    expect(claimEmail).toHaveBeenCalledWith('u1', 'nod', 'sam@example.com')
    expect(updates).toHaveLength(0)
  })

  it('does nothing for a cancelled, rescheduled or already-sent card', async () => {
    results.push([])
    await expect(sendScheduledGroup('g1')).resolves.toBe('not_due')
    expect(updates).toHaveLength(0)
  })

  it('clears the schedule instead of sending an empty card', async () => {
    results.push([{ id: 'g1', organizerName: 'Ada' }], [{ value: 0 }], undefined)
    await expect(sendScheduledGroup('g1')).resolves.toBe('skipped')
    expect(updates[0]).toMatchObject({ scheduledPublishAt: null })
    expect(deliverGroupNodEmail).not.toHaveBeenCalled()
  })

  it('skips when another run claimed the card first', async () => {
    results.push([{ id: 'g1', organizerName: 'Ada' }], [{ value: 1 }], [])
    await expect(sendScheduledGroup('g1')).resolves.toBe('skipped')
    expect(deliverGroupNodEmail).not.toHaveBeenCalled()
  })
})
