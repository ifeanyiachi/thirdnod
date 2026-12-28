import { describe, expect, it } from 'vitest'
import { generateCode, generateSlug } from './slug'

describe('generateCode', () => {
  it('is ten characters that are hard to misread', () => {
    const codes = Array.from({ length: 200 }, () => generateCode())
    for (const code of codes) expect(code).toMatch(/^[0-9a-hjkmnp-tv-z]{10}$/)
    expect(new Set(codes).size).toBe(200)
    expect(generateCode(8)).toHaveLength(8)
  })
})

describe('generateSlug', () => {
  it('ends in ten random characters', () => {
    const slugs = Array.from({ length: 200 }, () => generateSlug('Happy birthday, Ada!'))
    for (const slug of slugs) expect(slug).toMatch(/^happy-birthday-ada-[a-z0-9]{10}$/)
    expect(new Set(slugs).size).toBe(200)
  })

  it('has a shorter form for names people type', () => {
    expect(generateSlug('Acme', 4)).toMatch(/^acme-[a-z0-9]{4}$/)
  })

  it('copes with text that has no letters', () => {
    expect(generateSlug('<b>❤️</b>')).toMatch(/^nod-[a-z0-9]{10}$/)
  })
})
