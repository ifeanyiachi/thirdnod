import { describe, expect, it } from 'vitest'
import { deadlineLabel, formatDuration, groupChecklist, waitingGuests } from './group-checklist'

const nextOf = (args: Parameters<typeof groupChecklist>[0]) =>
  groupChecklist(args).filter((s) => s.next).map((s) => s.key)

describe('groupChecklist', () => {
  it('highlights exactly one step for each stage of a card (Phase 4)', () => {
    expect(nextOf({ invitedCount: 0, organizerSigned: false, sent: false })).toEqual(['invite'])
    expect(nextOf({ invitedCount: 3, organizerSigned: false, sent: false })).toEqual(['sign'])
    // Signed first, nobody invited yet: inviting is still the next step.
    expect(nextOf({ invitedCount: 0, organizerSigned: true, sent: false })).toEqual(['invite'])
    expect(nextOf({ invitedCount: 3, organizerSigned: true, sent: false })).toEqual(['send'])
  })

  it('marks every step done and none next once sent', () => {
    const steps = groupChecklist({ invitedCount: 0, organizerSigned: false, sent: true })
    expect(steps.every((s) => s.done)).toBe(true)
    expect(steps.some((s) => s.next)).toBe(false)
  })

  it('always counts the card as created', () => {
    expect(groupChecklist({ invitedCount: 0, organizerSigned: false, sent: false })[0]).toEqual({
      key: 'create',
      done: true,
      next: false,
    })
  })
})

describe('deadlineLabel', () => {
  const now = new Date('2026-10-05T12:00:00Z')
  it('counts whole days left', () => {
    expect(deadlineLabel('2026-10-11T12:00:00Z', now)).toBe('6 days left')
    expect(deadlineLabel('2026-10-06T09:00:00Z', now)).toBe('1 day left')
    expect(deadlineLabel('2026-10-05T12:00:00Z', now)).toBe('Due today')
    expect(deadlineLabel('2026-10-03T12:00:00Z', now)).toBe('Deadline passed')
  })
  it('is null with no deadline', () => {
    expect(deadlineLabel(null, now)).toBeNull()
  })
})

describe('formatDuration', () => {
  it('formats minutes and seconds', () => {
    expect(formatDuration(24)).toBe('0:24')
    expect(formatDuration(75)).toBe('1:15')
    expect(formatDuration(0)).toBe('0:00')
  })
})

describe('waitingGuests', () => {
  it('leaves out the organizer and people who signed', () => {
    const rows = [
      { id: 'org', userId: 'u1', nodId: null, openedAt: null },
      { id: 'a', userId: null, nodId: 'n1', openedAt: '2026-10-01' },
      { id: 'b', userId: null, nodId: null, openedAt: '2026-10-02' },
      { id: 'c', userId: null, nodId: null, openedAt: null },
      { id: 'd', userId: 'u2', nodId: null, openedAt: null },
    ]
    const r = waitingGuests(rows, 'u1')
    expect(r.waiting.map((w) => w.id)).toEqual(['b', 'c', 'd'])
    expect(r.opened).toBe(1)
    expect(r.invited).toBe(2)
  })
})
