import { describe, expect, it } from 'vitest'
import {
  contactFillUpdate,
  findMatchingContact,
  newContactValues,
  type ExistingContact,
  type RecipientForContact,
} from './contact-match'

const contact = (over: Partial<ExistingContact> = {}): ExistingContact => ({
  id: 'c1',
  name: 'Ada Okafor',
  email: null,
  phoneNumber: null,
  streetAddress: null,
  state: null,
  country: null,
  ...over,
})

const recipient = (over: Partial<RecipientForContact> = {}): RecipientForContact => ({
  name: 'Ada Okafor',
  email: null,
  phoneNumber: null,
  address: null,
  ...over,
})

describe('findMatchingContact', () => {
  it('matches on email first, ignoring case and spaces', () => {
    const byName = contact({ id: 'name', name: 'Ada Okafor' })
    const byEmail = contact({ id: 'email', name: 'A. Okafor', email: 'Ada@Example.com' })
    expect(findMatchingContact([byName, byEmail], recipient({ email: ' ada@example.com ' }))?.id).toBe('email')
  })

  it('falls back to phone, comparing digits only', () => {
    const c = contact({ id: 'phone', name: 'Someone else', phoneNumber: '+234 803 000 0000' })
    expect(findMatchingContact([c], recipient({ name: 'Ada', phoneNumber: '+2348030000000' }))?.id).toBe('phone')
  })

  it('ignores a phone that is only a country code', () => {
    const c = contact({ id: 'phone', name: 'Someone else', phoneNumber: '+234' })
    expect(findMatchingContact([c], recipient({ name: 'Ada', phoneNumber: '+234' }))).toBeNull()
  })

  it('then matches the exact name, case- and space-insensitive', () => {
    const c = contact({ id: 'n', name: 'ada  okafor' })
    expect(findMatchingContact([c], recipient({ name: 'Ada Okafor' }))?.id).toBe('n')
  })

  it('does not match a partial name', () => {
    expect(findMatchingContact([contact({ name: 'Ada' })], recipient({ name: 'Ada Okafor' }))).toBeNull()
  })

  it('moves on to the name when no contact has the email', () => {
    const c = contact({ id: 'n', email: 'other@example.com' })
    expect(findMatchingContact([c], recipient({ email: 'ada@example.com' }))?.id).toBe('n')
  })
})

describe('contactFillUpdate', () => {
  it('fills only empty fields and never overwrites', () => {
    const existing = contact({ email: 'old@example.com', phoneNumber: null })
    const update = contactFillUpdate(existing, recipient({ email: 'new@example.com', phoneNumber: '+2348030000000' }))
    expect(update).toEqual({ phoneNumber: '+2348030000000' })
  })

  it('saves the physical-copy address when the contact has none', () => {
    const update = contactFillUpdate(contact(), recipient({ address: { address: '1 Main St', state: 'Lagos', country: 'Nigeria' } }))
    expect(update).toEqual({ streetAddress: '1 Main St', state: 'Lagos', country: 'Nigeria' })
  })

  it('leaves a contact address alone if any part of it exists', () => {
    const update = contactFillUpdate(contact({ country: 'Ghana' }), recipient({ address: { address: '1 Main St', state: 'Lagos', country: 'Nigeria' } }))
    expect(update).toEqual({})
  })
})

describe('newContactValues', () => {
  it('returns null without a name', () => {
    expect(newContactValues(recipient({ name: '  ' }))).toBeNull()
  })

  it('keeps only real values', () => {
    expect(newContactValues(recipient({ email: '', phoneNumber: '+234', address: { address: '1 Main St', state: '', country: 'Nigeria' } }))).toEqual({
      name: 'Ada Okafor',
      email: null,
      phoneNumber: null,
      streetAddress: '1 Main St',
      state: null,
      country: 'Nigeria',
    })
  })
})
