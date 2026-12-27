import { describe, expect, it } from 'vitest'
import { safeRedirectPath } from './safe-redirect'

describe('safeRedirectPath', () => {
  it('keeps paths on this site', () => {
    for (const path of ['/nods', '/nods/new?resume=1#top', '/groups/abc?next=https://x.example', '/']) {
      expect(safeRedirectPath(path)).toBe(path)
    }
  })

  it('refuses everything a browser would take elsewhere', () => {
    const elsewhere = [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example/login',
      '/\t/evil.example',
      '/\n/evil.example',
      '\\\\evil.example',
      '/.//evil.example',
      '/a/..//evil.example',
      'javascript:alert(1)',
      ' //evil.example',
    ]
    for (const raw of elsewhere) expect(safeRedirectPath(raw), JSON.stringify(raw)).toBeNull()
  })

  it('refuses missing and odd values', () => {
    for (const raw of [undefined, null, '', 5, ['/nods'], 'nods']) expect(safeRedirectPath(raw)).toBeNull()
  })
})
