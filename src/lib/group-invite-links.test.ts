import { describe, expect, it } from 'vitest'
import { contributorInviteUrl, whatsappReminderUrl } from './group-invite-links'

describe('contributorInviteUrl', () => {
  it('points at the group invite page and carries the row id (B5)', () => {
    expect(contributorInviteUrl('https://thirdnod.com', 'ada-k7', 'row-1')).toBe(
      'https://thirdnod.com/group/ada-k7?c=row-1',
    )
  })
})

describe('whatsappReminderUrl', () => {
  it('strips formatting from the number and encodes the message', () => {
    expect(whatsappReminderUrl('+234 803-555 0142', 'Hi Bayo & co')).toBe(
      'https://wa.me/2348035550142?text=Hi%20Bayo%20%26%20co',
    )
  })

  it('returns null when there is no usable number', () => {
    expect(whatsappReminderUrl(null, 'hi')).toBeNull()
    expect(whatsappReminderUrl('n/a', 'hi')).toBeNull()
  })
})
