import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProductDescription } from '@/components/shop/product-description'
import { descriptionText } from './product-description'

const html = (description: string) =>
  renderToStaticMarkup(createElement(ProductDescription, { description })).replace(/ class="[^"]*"/g, '')

describe('ProductDescription', () => {
  it('shows the formatting the admin editor saves', () => {
    const saved =
      '<h2>In the box</h2><p>A <strong>lovely</strong> <em>warm</em> <u>gift</u>.<br>Enjoy</p><ul><li><p>Cocoa</p></li><li><p>Tea</p></li></ul><ol><li><p>Open</p></li></ol>'
    expect(html(saved)).toBe(`<div>${saved.replace('<br>', '<br/>')}</div>`)
  })

  it('leaves plain text alone', () => {
    expect(html('Sizes < 5 & > 2\nSecond line')).toBe('<div><p>Sizes &lt; 5 &amp; &gt; 2\nSecond line</p></div>')
  })

  it('shows escaped characters once, never as tags', () => {
    expect(html('<p>Tea &amp; cake &lt;b&gt; &amp;lt;</p>')).toBe('<div><p>Tea &amp; cake &lt;b&gt; &amp;lt;</p></div>')
  })

  it('drops tags and attributes it does not know', () => {
    const out = html('<p onclick="x()" style="color:red">Hi<img src=x onerror="x()"><script>x()</script></p>')
    expect(out).toBe('<div><p>Hix()</p></div>')
  })

  it('links only to web addresses', () => {
    expect(html('<p><a href="https://a.com/?b=1&amp;c=2">Shop</a></p>')).toBe(
      '<div><p><a href="https://a.com/?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">Shop</a></p></div>',
    )
    expect(html('<p><a href="javascript:alert(1)">Shop</a></p>')).toBe('<div><p>Shop</p></div>')
  })

  it('copes with tags left open or closed twice', () => {
    expect(html('<p>One <strong>two</p></em><p>Three')).toBe('<div><p>One <strong>two</strong></p><p>Three</p></div>')
  })
})

describe('descriptionText', () => {
  it('keeps words apart between lines but not inside them', () => {
    expect(descriptionText('<h2>Box</h2><p>Co<strong>coa</strong>&nbsp;&amp; tea</p><ul><li><p>A</p></li><li><p>B</p></li></ul>')).toBe(
      'Box Cocoa & tea A B',
    )
  })

  it('returns plain text as it is, and nothing for an empty description', () => {
    expect(descriptionText('Sizes < 5')).toBe('Sizes < 5')
    expect(descriptionText('<p></p>')).toBe('')
    expect(descriptionText(null)).toBe('')
  })
})
