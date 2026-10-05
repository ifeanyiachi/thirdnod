import { describe, expect, it } from 'vitest'
import { buildGroupThanksEmail } from './group-thanks-email'

describe('buildGroupThanksEmail', () => {
  it('builds a useful notification and escapes recipient content in HTML', () => {
    const email = buildGroupThanksEmail({
      recipientName: 'Ada <3',
      contributorName: 'Bola',
      note: 'You made <me> smile & cry',
      viewUrl: 'https://thirdnod.example/n/group/123',
    })

    expect(email.subject).toBe('Ada <3 sent a thank-you for the card')
    expect(email.html).toContain('Hi Bola')
    expect(email.html).toContain('Ada &lt;3')
    expect(email.html).toContain('You made &lt;me&gt; smile &amp; cry')
    expect(email.html).toContain('https://thirdnod.example/n/group/123')
    expect(email.text).toContain('You made <me> smile & cry')
  })
})
