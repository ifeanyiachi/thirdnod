import { describe, expect, it } from 'vitest'
import { pageNumbers } from './page-numbers'

describe('pageNumbers', () => {
  it('lists every page when there are few', () => {
    expect(pageNumbers(1, 1)).toEqual([1])
    expect(pageNumbers(2, 4)).toEqual([1, 2, 3, 4])
  })
  it('puts gaps between far pages, but never hides a single page', () => {
    expect(pageNumbers(1, 9)).toEqual([1, 2, 'gap', 9])
    expect(pageNumbers(5, 9)).toEqual([1, 'gap', 4, 5, 6, 'gap', 9])
    expect(pageNumbers(4, 9)).toEqual([1, 2, 3, 4, 5, 'gap', 9])
  })
})
