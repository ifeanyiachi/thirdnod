import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { gifOrOwnMediaUrl, isOwnMediaUrl, ownMediaUrl } from './media-url'

const STORAGE = 'https://files.example/bucket'

beforeEach(() => vi.stubEnv('R2_PUBLIC_URL', STORAGE))
afterEach(() => vi.unstubAllEnvs())

describe('isOwnMediaUrl', () => {
  it('accepts our uploads, with or without a slash on the setting', () => {
    expect(isOwnMediaUrl(`${STORAGE}/nod-audio/a.webm`)).toBe(true)
    expect(isOwnMediaUrl('https://files.example/a.webp', 'https://files.example/')).toBe(true)
  })

  it('refuses everything else', () => {
    for (const url of [
      'https://evil.example/a.webm',
      'https://files.example.evil.example/bucket/a',
      'https://files.example@evil.example/bucket/a',
      `${STORAGE}/../other/a`,
      `${STORAGE}/%2e%2e/other/a`,
      `${STORAGE}-other/a`,
      'http://files.example/bucket/a',
      'javascript:alert(1)',
      '/bucket/a',
      '',
    ]) expect(isOwnMediaUrl(url), url).toBe(false)
  })

  it('accepts nothing when storage is not set up', () => {
    vi.stubEnv('R2_PUBLIC_URL', undefined)
    expect(isOwnMediaUrl(`${STORAGE}/a`)).toBe(false)
  })
})

describe('schemas', () => {
  it('take Tenor GIFs only where GIFs are allowed', () => {
    const gif = 'https://media.tenor.com/abc/cat.gif'
    expect(gifOrOwnMediaUrl.safeParse(gif).success).toBe(true)
    expect(gifOrOwnMediaUrl.safeParse(`${STORAGE}/a.webp`).success).toBe(true)
    expect(gifOrOwnMediaUrl.safeParse('https://nottenor.com/cat.gif').success).toBe(false)
    expect(ownMediaUrl.safeParse(gif).success).toBe(false)
  })
})
