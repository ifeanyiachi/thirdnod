import { describe, expect, it } from 'vitest'
import { findModuleBoundaryViolations } from '../../scripts/check-module-boundaries'

describe('module boundaries', () => {
  it('has no cross-module imports outside the composition root', async () => {
    await expect(findModuleBoundaryViolations()).resolves.toEqual([])
  })
})
