import { describe, expect, it } from 'vitest'
import { wallColumns } from './wall-columns'

const height = (n: number) => n

describe('wallColumns', () => {
  it('fills the top row in order, then the shortest column', () => {
    expect(wallColumns([5, 1, 3, 2], 3, height)).toEqual([[5], [1, 2], [3]])
  })

  it('starts beside the lead nod, not under it', () => {
    expect(wallColumns([2, 2, 2, 2, 1], 4, height, 3)).toEqual([[1], [], [2, 2], [2, 2]])
  })

  it('keeps earlier nods in place when more are added', () => {
    const before = wallColumns([4, 2, 6, 1, 3], 4, height, 5)
    const after = wallColumns([4, 2, 6, 1, 3, 7, 2, 5], 4, height, 5)
    before.forEach((column, i) => expect(after[i]!.slice(0, column.length)).toEqual(column))
  })
})
