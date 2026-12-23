import { describe, expect, it } from 'vitest'
import { contactMessageSchema } from './contact-message'

const valid = { name: 'Ada', email: ' ada@example.com ', topic: 'Group card', message: 'Hello' }
const ok = (data: unknown) => contactMessageSchema.safeParse(data).success

describe('contactMessageSchema', () => {
  it('accepts a complete message and trims the email', () => {
    expect(contactMessageSchema.parse(valid).email).toBe('ada@example.com')
  })

  it('rejects a bad email, blank fields and unknown topics', () => {
    expect(ok({ ...valid, email: '0803 123 4567' })).toBe(false)
    expect(ok({ ...valid, name: '  ' })).toBe(false)
    expect(ok({ ...valid, message: '  ' })).toBe(false)
    expect(ok({ ...valid, topic: 'Nope' })).toBe(false)
  })
})
