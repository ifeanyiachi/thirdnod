import { describe, expect, it } from 'vitest'
import { contributorInviteUrl, groupShareMessage, whatsappReminderUrl, whatsappShareUrl } from './group-invite-links'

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

describe('groupShareMessage', () => {
  it('names the recipient, quotes the card line and ends with the link (Phase 3)', () => {
    expect(
      groupShareMessage({ recipientName: ' Ada ', line: ' Thank you for everything ', inviteUrl: 'https://x.co/group/ab' }),
    ).toBe(
      `We're signing a group card for Ada. "Thank you for everything" Add your message here, no account needed: https://x.co/group/ab`,
    )
  })

  it('leaves out an empty line and falls back when there is no name', () => {
    expect(groupShareMessage({ recipientName: null, line: '  ', inviteUrl: 'https://x.co/g' })).toBe(
      "We're signing a group card for someone special. Add your message here, no account needed: https://x.co/g",
    )
  })
})

describe('whatsappShareUrl', () => {
  it('opens WhatsApp with no number and the message encoded', () => {
    expect(whatsappShareUrl('Hi & https://x.co/g?a=1')).toBe(
      'https://wa.me/?text=Hi%20%26%20https%3A%2F%2Fx.co%2Fg%3Fa%3D1',
    )
  })
})
