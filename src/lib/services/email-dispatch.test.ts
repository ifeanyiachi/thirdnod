import { beforeEach, describe, expect, it, vi } from 'vitest'

const { inserted, sendEmail } = vi.hoisted(() => ({ inserted: [] as unknown[], sendEmail: vi.fn() }))
vi.mock('../db', () => ({
  db: {
    select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ name: '<a href="https://evil.test">Ada</a>' }] }) }) }),
    insert: () => ({ values: async (row: unknown) => void inserted.push(row) }),
  },
}))
vi.mock('../email', () => ({ sendEmail }))
vi.mock('../env', () => ({ env: { APP_URL: 'https://thirdnod.test' } }))

import { deliverGroupNodEmail, deliverNodEmail } from './email-dispatch'

describe('nod emails', () => {
  beforeEach(() => {
    inserted.length = 0
    sendEmail.mockReset().mockResolvedValue({ ok: true })
  })

  it('escapes names in the HTML, header included', async () => {
    await deliverNodEmail('n1', 'slug', 'jane@example.com', '<img src=x>', 'u1')
    await deliverGroupNodEmail('g1', 'jane@example.com', '<img src=x>', '<b>Bo</b>')
    for (const [{ html }] of sendEmail.mock.calls) {
      expect(html).not.toMatch(/<img|<b>|evil\.test">/)
      expect(html).toContain('&lt;img src=x&gt;')
    }
  })

  it('reports and records whether the email went out', async () => {
    await expect(deliverNodEmail('n1', 'slug', 'jane@example.com', 'Jane', 'u1')).resolves.toBe(true)
    sendEmail.mockResolvedValue({ ok: false, error: 'down' })
    await expect(deliverNodEmail('n1', 'slug', 'jane@example.com', 'Jane', 'u1')).resolves.toBe(false)
    expect(inserted).toMatchObject([{ status: 'sent' }, { status: 'failed', errorMessage: 'down' }])
  })
})
