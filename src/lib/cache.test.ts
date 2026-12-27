import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('./operational-metrics', () => ({ recordOperationalMetric: () => Promise.resolve() }))

import { clearReadCacheForTests, getOrSetCached, getReadCacheStats } from './cache'

const read = (key: string, ttlMs = 60_000, loader = () => Promise.resolve(key)) =>
  getOrSetCached({ namespace: 'public_wall', key, ttlMs, loader })

describe('read cache size', () => {
  beforeEach(() => {
    clearReadCacheForTests()
    vi.useRealTimers()
  })

  it('never keeps more than 500 entries, dropping the oldest', async () => {
    for (let i = 0; i < 620; i++) await read(`search:${i}`)
    expect(getReadCacheStats().activeEntries).toBe(500)
    const reload = vi.fn(() => Promise.resolve('fresh'))
    await expect(read('search:619', 60_000, reload)).resolves.toBe('search:619')
    await expect(read('search:0', 60_000, reload)).resolves.toBe('fresh')
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('drops expired entries before current ones', async () => {
    vi.useFakeTimers()
    await read('current')
    for (let i = 0; i < 499; i++) await read(`short:${i}`, 10)
    vi.advanceTimersByTime(20)
    await read('new')
    expect(getReadCacheStats().activeEntries).toBe(2)
  })
})
