import { Fragment } from 'react'
import { parseDescription, type DescriptionNode, type DescriptionTag } from '@/lib/product-description'

const STYLES: Partial<Record<DescriptionTag, string>> = {
  h2: 'text-title-sm font-semibold text-foreground',
  h3: 'font-semibold text-foreground',
  ul: 'flex list-disc flex-col gap-1 pl-5',
  ol: 'flex list-decimal flex-col gap-1 pl-5',
  blockquote: 'border-l-2 border-border pl-3',
  pre: 'whitespace-pre-wrap',
  hr: 'border-border',
  strong: 'font-semibold text-foreground',
  a: 'underline underline-offset-2',
}

function render(nodes: DescriptionNode[]) {
  return nodes.map((node, i) => {
    if (typeof node === 'string') return <Fragment key={i}>{node}</Fragment>
    const { tag: Tag, href, children } = node
    if (Tag === 'br' || Tag === 'hr') return <Tag key={i} className={STYLES[Tag]} />
    if (Tag === 'a') {
      if (!href) return <Fragment key={i}>{render(children)}</Fragment>
      return (
        <a key={i} href={href} target="_blank" rel="noopener noreferrer" className={STYLES.a}>
          {render(children)}
        </a>
      )
    }
    return (
      <Tag key={i} className={STYLES[Tag]}>
        {render(children)}
      </Tag>
    )
  })
}

/** A product's full description, with the formatting it was given in the admin panel. */
export function ProductDescription({ description }: { description: string }) {
  const nodes = parseDescription(description)
  return (
    <div className="flex flex-col gap-2 text-body leading-relaxed text-muted-foreground">
      {nodes ? render(nodes) : <p className="whitespace-pre-line">{description}</p>}
    </div>
  )
}
