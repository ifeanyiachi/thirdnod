import { describe, expect, it } from 'vitest'
import { defaultSendTime, sendProblem } from './group-send'

const now = new Date('2026-10-05T12:00:00Z')

describe('sendProblem', () => {
  it('needs a way to reach the recipient unless the organizer shares the link (B2, decision 5)', () => {
    expect(sendProblem({ when: 'now', delivery: 'email', email: null, phone: null, now })).toMatch(/email/)
    expect(sendProblem({ when: 'now', delivery: 'whatsapp', email: null, phone: 'n/a', now })).toMatch(/WhatsApp/)
    expect(sendProblem({ when: 'now', delivery: 'link', email: null, phone: null, now })).toBeNull()
    expect(sendProblem({ when: 'now', delivery: 'email', email: ' ada@example.com ', phone: null, now })).toBeNull()
    expect(sendProblem({ when: 'now', delivery: 'whatsapp', email: null, phone: '+234 803 555 0100', now })).toBeNull()
  })

  it('only schedules email deliveries, at a future time within 90 days', () => {
    const later = new Date(now.getTime() + 3_600_000)
    expect(sendProblem({ when: 'scheduled', delivery: 'email', email: 'a@b.co', phone: null, scheduledAt: later, now })).toBeNull()
    expect(sendProblem({ when: 'scheduled', delivery: 'whatsapp', email: null, phone: '08035550100', scheduledAt: later, now })).toMatch(
      /Scheduling needs an email/,
    )
    expect(sendProblem({ when: 'scheduled', delivery: 'link', email: null, phone: null, scheduledAt: later, now })).toMatch(
      /Scheduling needs an email/,
    )
    expect(sendProblem({ when: 'scheduled', delivery: 'email', email: 'a@b.co', phone: null, scheduledAt: now, now })).toMatch(/future/)
    expect(
      sendProblem({ when: 'scheduled', delivery: 'email', email: 'a@b.co', phone: null, scheduledAt: '2027-03-01T09:00:00Z', now }),
    ).toMatch(/90 days/)
    expect(sendProblem({ when: 'scheduled', delivery: 'email', email: 'a@b.co', phone: null, scheduledAt: null, now })).toMatch(/Pick a time/)
  })
})

describe('defaultSendTime', () => {
  it('is 9:00 local on the deadline date (deadlines are stored as a UTC-midnight date)', () => {
    const at = defaultSendTime('2026-10-11T00:00:00Z', now)
    expect([at.getFullYear(), at.getMonth(), at.getDate(), at.getHours(), at.getMinutes()]).toEqual([2026, 9, 11, 9, 0])
  })

  it('falls back to the next 9:00 local with no deadline or a past one', () => {
    for (const deadline of [null, '2026-10-01T00:00:00Z']) {
      const at = defaultSendTime(deadline, now)
      expect(at.getHours()).toBe(9)
      expect(at.getMinutes()).toBe(0)
      expect(at.getTime()).toBeGreaterThan(now.getTime())
      expect(at.getTime() - now.getTime()).toBeLessThanOrEqual(24 * 3_600_000)
    }
  })
})
