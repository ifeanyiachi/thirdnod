import { beforeEach, describe, expect, it, vi } from 'vitest'

const { inserted, sendEmail } = vi.hoisted(() => ({ inserted: [] as unknown[], sendEmail: vi.fn() }))
vi.mock('../db', () => ({
  db: {
    select: () => ({
      from: () => {
        const query = {
          innerJoin: () => query,
          where: () => ({
            limit: async () => [
              { name: '<a href="https://evil.test">Ada</a>', email: 'org@example.com', organizerName: 'Bo', recipientName: '<img src=x>' },
            ],
          }),
        }
        return query
      },
    }),
    insert: () => ({ values: async (row: unknown) => void inserted.push(row) }),
  },
}))
vi.mock('../email', () => ({ sendEmail }))
vi.mock('../env', () => ({ env: { BETTER_AUTH_SECRET: 'x'.repeat(32), APP_URL: 'https://thirdnod.test' } }))

import {
  deliverGroupNodEmail,
  deliverNodEmail,
  notifyOrganizerOfGiftAddress,
  sendBadgeEarnedEmail,
  sendHighlightReceivedEmail,
  sendHighlightRejectedEmail,
  sendLevelUpEmail,
  sendNominationFeedbackEmail,
  sendRecognitionGapNudgeEmail,
  sendStreakReminderEmail,
  sendWeeklyEngagementDigestEmail,
} from './email-dispatch'

describe('nod emails', () => {
  beforeEach(() => {
    inserted.length = 0
    sendEmail.mockReset().mockResolvedValue({ ok: true })
  })

  it('escapes names in the HTML, header included', async () => {
    await deliverNodEmail('n1', 'slug', 'jane@example.com', '<img src=x>', 'u1')
    await deliverGroupNodEmail('g1', 'https://x.co/g/code', 'jane@example.com', '<img src=x>', '<b>Bo</b>')
    for (const [{ html }] of sendEmail.mock.calls) {
      expect(html).not.toMatch(/<img|<b>|evil\.test">/)
      expect(html).toContain('&lt;img src=x&gt;')
    }
  })

  it('tells the organizer about a gift address, linking to it', async () => {
    await notifyOrganizerOfGiftAddress('g1', false)
    await notifyOrganizerOfGiftAddress('g1', true)
    const [added, changed] = sendEmail.mock.calls.map(([mail]) => mail)
    expect(added).toMatchObject({ to: 'org@example.com', subject: '<img src=x> added a delivery address for their gift' })
    expect(changed.subject).toContain('changed the delivery address')
    expect(added.html).toContain('https://thirdnod.test/groups/g1')
    expect(added.html).toContain('&lt;img src=x&gt;')
    expect(added.html).not.toContain('<img')
  })

  it('escapes user text in workspace emails', async () => {
    const x = '<img/src=x>'
    const base = { recipientEmail: 'jane@example.com', recipientName: x, workspaceName: x, workspaceSlug: 'w' }
    await sendHighlightReceivedEmail({ ...base, senderName: x, highlightId: 'h' })
    await sendHighlightRejectedEmail({ ...base, rejectionNote: x, highlightId: 'h' })
    await sendBadgeEarnedEmail({ ...base, badgeName: x, badgeEmoji: '🏅', note: x })
    await sendLevelUpEmail({ ...base, levelName: x, level: 2 })
    await sendStreakReminderEmail({ ...base, currentStreak: 3 })
    await sendWeeklyEngagementDigestEmail({ ...base, teamSize: 3, avgScore: 1, scoreDelta: 0, gapCount: 0 })
    await sendRecognitionGapNudgeEmail({ ...base, memberName: x, daysSince: 9 })
    await sendNominationFeedbackEmail({ ...base, programName: x, programEmoji: null, feedbackLines: [x] })
    expect(sendEmail).toHaveBeenCalledTimes(8)
    for (const [{ html }] of sendEmail.mock.calls) {
      expect(html).not.toContain('<img')
      expect(html).toContain('&lt;img/src=x&gt;')
    }
  })

  it('reports and records whether the email went out', async () => {
    await expect(deliverNodEmail('n1', 'slug', 'jane@example.com', 'Jane', 'u1')).resolves.toBe(true)
    sendEmail.mockResolvedValue({ ok: false, error: 'down' })
    await expect(deliverNodEmail('n1', 'slug', 'jane@example.com', 'Jane', 'u1')).resolves.toBe(false)
    expect(inserted).toMatchObject([{ status: 'sent' }, { status: 'failed', errorMessage: 'down' }])
  })
})
