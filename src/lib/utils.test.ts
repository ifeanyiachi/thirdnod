import { describe, expect, it } from 'vitest'
import { formatBusinessDays } from './utils'

describe('formatBusinessDays', () => {
  it.each([
    [1, 1, '1 business day'],
    [1, null, '1 business day'],
    [2, 2, '2 business days'],
    [1, 2, '1–2 business days'],
    [0, 1, '0–1 business days'],
  ])('%s to %s', (min, max, text) => {
    expect(formatBusinessDays(min, max)).toBe(text)
  })
})
