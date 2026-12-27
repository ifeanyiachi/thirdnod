import { describe, expect, it } from 'vitest'
import { nameForEmail } from './email-templates'

describe('nameForEmail', () => {
  it('leaves nothing a mail app would turn into a link', () => {
    for (const name of ['https://evil.example/pay', 'www.evil.example', 'ask bob@evil.example', 'evil。example', 'ftp://evil.example']) {
      expect(nameForEmail(name)).not.toMatch(/\S[.。]\S|:\/\/|@/)
    }
  })

  it('keeps real names readable', () => {
    for (const name of ['Ada Obi', 'Dr. Chioma', "N'Golo Kanté", 'Ìyá Àgbà', 'Mum ❤️', '👩‍👧 Tolu']) expect(nameForEmail(name)).toBe(name)
    expect(nameForEmail('St.John')).toBe('St. John')
  })

  it('puts it on one line and keeps it short', () => {
    expect(nameForEmail('Ada\r\nBcc: all\u202e')).toBe('Ada Bcc: all')
    expect(nameForEmail('a'.repeat(500))).toHaveLength(100)
  })
})
