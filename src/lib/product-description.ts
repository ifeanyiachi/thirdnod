/**
 * Product descriptions come from the admin panel's text editor, which saves HTML, or from a
 * spreadsheet import, which saves plain text. This reads both without ever handing HTML to the
 * browser: known formatting tags become a tree to render, anything else is dropped to its text.
 */

const FORMATTING = ['p', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'pre', 'hr', 'br', 'strong', 'em', 'u', 's', 'code', 'a'] as const
const INLINE = new Set<string>(['strong', 'em', 'u', 's', 'code', 'a'])
const EMPTY = new Set<string>(['hr', 'br'])

export type DescriptionTag = (typeof FORMATTING)[number]
export type DescriptionNode = string | DescriptionElement
export type DescriptionElement = { tag: DescriptionTag; href?: string; children: DescriptionNode[] }

const TAG = /<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|'[^']*'|[^"'<>])*)>/gi
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: '\u00a0' }

function decode(text: string) {
  return text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name]!)
}

function isFormatting(name: string): name is DescriptionTag {
  return (FORMATTING as readonly string[]).includes(name)
}

/** The formatting in a description, or null when it is plain text. */
export function parseDescription(description: string): DescriptionNode[] | null {
  const tags = [...description.matchAll(TAG)]
  if (!tags.some((t) => isFormatting(t[2]!.toLowerCase()))) return null

  const root: DescriptionNode[] = []
  const open: DescriptionElement[] = []
  const add = (node: DescriptionNode) => (open.at(-1)?.children ?? root).push(node)
  let end = 0

  for (const match of tags) {
    if (match.index > end) add(decode(description.slice(end, match.index)))
    end = match.index + match[0].length

    const tag = match[2]!.toLowerCase()
    if (!isFormatting(tag)) continue
    if (match[1]) {
      const at = open.map((el) => el.tag).lastIndexOf(tag)
      if (at !== -1) open.length = at
      continue
    }
    const element: DescriptionElement = { tag, children: [] }
    if (tag === 'a') {
      const href = decode(/\shref="([^"]*)"/i.exec(match[3]!)?.[1] ?? '')
      if (/^https?:\/\//i.test(href)) element.href = href
    }
    add(element)
    if (!EMPTY.has(tag)) open.push(element)
  }
  if (end < description.length) add(decode(description.slice(end)))
  return root
}

function textOf(nodes: DescriptionNode[]): string {
  return nodes
    .map((n) => (typeof n === 'string' ? n : INLINE.has(n.tag) ? textOf(n.children) : ` ${textOf(n.children)} `))
    .join('')
}

/** A description as one line of plain text, for cards and other short previews. */
export function descriptionText(description: string | null): string {
  if (!description) return ''
  const nodes = parseDescription(description)
  return nodes ? textOf(nodes).replace(/\s+/g, ' ').trim() : description
}
