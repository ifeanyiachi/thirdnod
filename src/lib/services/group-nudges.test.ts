import { beforeEach, describe, expect, it, vi } from 'vitest'

// Each awaited db query chain resolves to the next queued result, in call order.
const { results, updates, scheduleEventIfNotExists, sendEmail } = vi.hoisted(() => ({
  results: [] as unknown[],
  updates: [] as unknown[],
  scheduleEventIfNotExists: vi.fn(),
  sendEmail: vi.fn(),
}))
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
vi.mock('../db/schema', () => ({ groupNods: {}, groupNodContributors: {} }))
vi.mock('../email', () => ({ sendEmail, escapeHtml: (s: string) => s }))
vi.mock('../env', () => ({ env: { APP_URL: 'https://thirdnod.com' } }))
vi.mock('../event-queue', () => ({ scheduleEventIfNotExists }))

import { scheduleGroupNudges, sendGroupNudge } from './group-nudges'

const DAY = 24 * 60 * 60 * 1000
const deadline = new Date('2027-01-10T18:00:00.000Z')
const group = {
  id: 'g1',
  organizerId: 'org',
  title: 'For Sam',
  inviteCode: 'abc',
  submissionDeadline: deadline,
}

describe('scheduleGroupNudges', () => {
  beforeEach(() => vi.clearAllMocks())

  it('queues the 3-day, 1-day and after-deadline nudges for that deadline', async () => {
    await scheduleGroupNudges('g1', deadline, new Date(deadline.getTime() - 10 * DAY))

    expect(scheduleEventIfNotExists.mock.calls).toEqual([
      ['group_nudge', new Date('2027-01-07T18:00:00.000Z'), { groupId: 'g1', nudgeType: '3-day', deadline: deadline.toISOString() }, `g1:3-day:${deadline.toISOString()}`],
      ['group_nudge', new Date('2027-01-09T18:00:00.000Z'), { groupId: 'g1', nudgeType: '1-day', deadline: deadline.toISOString() }, `g1:1-day:${deadline.toISOString()}`],
      ['group_nudge', new Date('2027-01-11T00:00:00.000Z'), { groupId: 'g1', nudgeType: 'past-deadline', deadline: deadline.toISOString() }, `g1:past-deadline:${deadline.toISOString()}`],
    ])
  })

  it('skips nudges whose time has already passed', async () => {
    await scheduleGroupNudges('g1', deadline, new Date(deadline.getTime() - 2 * DAY))
    expect(scheduleEventIfNotExists.mock.calls.map((c) => c[2].nudgeType)).toEqual(['1-day', 'past-deadline'])
  })

  it('does nothing without a deadline', async () => {
    await scheduleGroupNudges('g1', null)
    expect(scheduleEventIfNotExists).not.toHaveBeenCalled()
  })
})

describe('sendGroupNudge', () => {
  beforeEach(() => {
    results.length = 0
    updates.length = 0
    vi.clearAllMocks()
    sendEmail.mockResolvedValue(undefined)
  })

  it('emails contributors who have not signed and marks them nudged', async () => {
    results.push(
      [group],
      [
        { id: 'c1', contributorName: 'Ada Lovelace', contributorEmail: 'ada@example.com' },
        { id: 'c2', contributorName: 'No Email', contributorEmail: null },
      ],
      undefined, // nudgeSentAt update
    )
    await expect(sendGroupNudge('g1', '1-day', deadline.toISOString())).resolves.toBe(1)
    expect(sendEmail).toHaveBeenCalledTimes(1)
    expect(sendEmail.mock.calls[0]![0]).toMatchObject({ to: 'ada@example.com' })
    expect(updates[0]).toHaveProperty('nudgeSentAt')
  })

  it('does nothing when the deadline changed after the nudge was queued', async () => {
    results.push([{ ...group, submissionDeadline: new Date('2027-01-12T18:00:00.000Z') }])
    await expect(sendGroupNudge('g1', '1-day', deadline.toISOString())).resolves.toBe(0)
    expect(sendEmail).not.toHaveBeenCalled()
  })

  it('does nothing for a sent card or one with auto-nudge off', async () => {
    results.push([])
    await expect(sendGroupNudge('g1', '3-day', deadline.toISOString())).resolves.toBe(0)
    expect(sendEmail).not.toHaveBeenCalled()
  })
})
