import { describe, expect, it } from 'vitest'
import { generateSlug } from './slug'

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
