import { describe, expect, it } from 'vitest'
import { formatGiftPassword, readGiftPassword } from './gift-password'

describe('gift passwords', () => {
  it('are read back however they are typed', () => {
    expect(formatGiftPassword('k7m4xq')).toBe('K7M-4XQ')
    for (const typed of ['K7M-4XQ', 'k7m4xq', ' k7m 4xq ', 'K7M–4XQ']) expect(readGiftPassword(typed)).toBe('k7m4xq')
  })
  it('take a letter we never use for the digit it looks like', () => {
    expect(readGiftPassword('OIL-4XQ')).toBe('0114xq')
  })
})
