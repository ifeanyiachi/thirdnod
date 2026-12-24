import { expect, test } from '@playwright/test'

// When a component throws during server rendering, React sends an empty page and the browser
// draws it instead (error #419). The page still works, so only the raw HTML shows it.
for (const path of ['/', '/about', '/contact', '/nods/new', '/wall', '/login']) {
  test(`${path} arrives from the server complete`, async ({ request }) => {
    const html = await (await request.get(path)).text()
    expect(html).toContain('<h1')
    expect(html, 'part of the page failed to render on the server').not.toContain('<!--$!-->')
  })
}
