import { describe, expect, it } from 'vitest'
import { contributorInviteUrl, groupShareMessage, inviteSearch, personError, publicCardPath, whatsappReminderUrl, whatsappShareUrl } from './group-invite-links'

describe('contributorInviteUrl', () => {
  it('is the person’s own code', () => {
    expect(contributorInviteUrl('https://thirdnod.com', 'ada-k7', { id: 'row-1', inviteCode: 'h6t2pz9k4d' })).toBe('https://thirdnod.com/s/h6t2pz9k4d')
  })
  it('carries the row id for people invited before they had one (B5)', () => {
    expect(contributorInviteUrl('https://thirdnod.com', 'ada-k7', { id: 'row-1', inviteCode: null })).toBe('https://thirdnod.com/s/ada-k7?c=row-1')
  })
})

describe('publicCardPath', () => {
  it('is the public code, or the id on cards sent before there were codes', () => {
    expect(publicCardPath({ id: 'g1', publicCode: 'b3n8wr5c0j' })).toBe('/c/b3n8wr5c0j')
    expect(publicCardPath({ id: 'g1', publicCode: null })).toBe('/n/group/g1')
  })
})

describe('inviteSearch', () => {
  it('keeps a row id and nothing else', () => {
    const c = '91d4e6b0-2c5f-4a83-b7e9-08f3ad6c1e52'
    expect(inviteSearch({ c, x: 1 })).toEqual({ c })
    expect(inviteSearch({ c: 'nope' })).toEqual({})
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
      'We’re signing a Group Nod for Ada. “Thank you for everything” Add your message, no account needed: https://x.co/group/ab',
    )
  })

  it('leaves out an empty line and falls back when there is no name', () => {
    expect(groupShareMessage({ recipientName: null, line: '  ', inviteUrl: 'https://x.co/g' })).toBe(
      'We’re signing a Group Nod for someone special. Add your message, no account needed: https://x.co/g',
    )
  })

  it('says the day to sign by, as stored in UTC', () => {
    expect(groupShareMessage({ recipientName: 'Ada', deadline: '2027-01-08T23:59:59.000Z', inviteUrl: 'https://x.co/g' })).toBe(
      'We’re signing a Group Nod for Ada. Add your message by Friday 8 January, no account needed: https://x.co/g',
    )
  })
})

describe('personError', () => {
  const add = (name: string, contact: string, people = [{ name: 'Dami', contact: 'dami@example.com' }]) =>
    personError({ name, contact }, people)

  it('takes an email or a phone number', () => {
    expect(add('Kofi', 'kofi@example.com')).toBeNull()
    expect(add('Kofi', ' +234 800 000 0001 ')).toBeNull()
  })
  it('catches missing and mistyped details', () => {
    expect(add('', 'kofi@example.com')).toMatch(/name/)
    expect(add('Kofi', '')).toMatch(/email or WhatsApp/)
    expect(add('Kofi', 'kofi@example')).toMatch(/doesn’t look like/)
    expect(add('Kofi', '1234')).toMatch(/doesn’t look like/)
  })
  it('catches someone already listed, and a full list', () => {
    expect(add('Dami', 'DAMI@example.com')).toMatch(/already/)
    const fifty = Array.from({ length: 50 }, (_, i) => ({ name: 'P', contact: `p${i}@example.com` }))
    expect(add('Kofi', 'kofi@example.com', fifty)).toMatch(/50 people/)
  })
})

describe('whatsappShareUrl', () => {
  it('opens WhatsApp with no number and the message encoded', () => {
    expect(whatsappShareUrl('Hi & https://x.co/g?a=1')).toBe(
      'https://wa.me/?text=Hi%20%26%20https%3A%2F%2Fx.co%2Fg%3Fa%3D1',
    )
  })
})
