import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { NodCover, longestWordFit } from './group-cover'

const cover = (occasion: 'custom' | 'birthday' | null, title?: string) =>
  renderToStaticMarkup(createElement(NodCover, { occasion, cover: null, recipientName: 'Ada', title }))

it('never prints "Custom" on a card', () => {
  expect(cover('custom', 'Get well soon, Ada')).not.toContain('Custom')
  expect(cover('custom', 'Get well soon, Ada')).toContain('A group nod')
  expect(cover('custom')).toContain('A nod for')
})

it('names every other occasion', () => {
  expect(cover('birthday', 'Happy birthday, Ada!')).toContain('Birthday')
})

it('sizes a title by its longest word', () => {
  // Plus Jakarta Sans bold, the widest face a title uses by default: "Congratulations," is 7.9em.
  expect(longestWordFit('Congratulations, Ada!', null) * 7.9).toBeLessThan(1)
  expect(longestWordFit('Congratulations, Ada!', null)).toBe(longestWordFit('Congratulations, Oluwaseun!', null))
  expect(longestWordFit('Thank you, Ada', null)).toBeGreaterThan(longestWordFit('Congratulations, Ada!', null))
})

it('stops shrinking for text with no spaces', () => {
  expect(longestWordFit('a'.repeat(200), null)).toBe(longestWordFit('a'.repeat(20), null))
  expect(longestWordFit(' ', null)).toBeLessThan(Infinity)
})
