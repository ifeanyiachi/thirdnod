import type { UIMessage } from 'ai'
import { Copy, Check, User, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { ChatToolResult } from './chat-tool-result'

type ProductResult = {
  id: string
  name: string
  slug: string
  basePrice: string
  salePrice: string | null
  currencyCode: string
  primaryImageUrl: string | null
  variants: Array<{ id: string; name: string; priceAdjustment: string }>
}

export function ChatMessage({
  message,
  onApplyMessage,
  onAddGift,
}: {
  message: UIMessage
  onApplyMessage?: (text: string) => void
  onAddGift?: (product: ProductResult) => void
}) {
  const isUser = message.role === 'user'

  return (
    <div className={cn('flex gap-2', isUser ? 'flex-row-reverse' : 'flex-row')}>
      <div
        className={cn(
          'flex size-6 shrink-0 items-center justify-center rounded-full mt-0.5',
          isUser ? 'bg-brand text-white' : 'bg-muted text-muted-foreground',
        )}
      >
        {isUser ? <User className="size-3.5" /> : <Sparkles className="size-3.5" />}
      </div>
      <div className={cn('flex flex-col gap-1 max-w-[85%]', isUser && 'items-end')}>
        {message.parts.map((part, i) => {
          if (part.type === 'text') {
            return (
              <TextPart
                key={i}
                text={part.text}
                isUser={isUser}
                onApplyMessage={onApplyMessage}
              />
            )
          }

          if (part.type.startsWith('tool-') || part.type === 'dynamic-tool') {
            const toolPart = part as {
              type: string
              toolName?: string
              state: string
              output: unknown
            }
            const toolName = toolPart.toolName ?? part.type.replace('tool-', '')
            return (
              <ChatToolResult
                key={i}
                toolName={toolName}
                state={toolPart.state}
                output={toolPart.output}
                onAddGift={onAddGift}
              />
            )
          }

          return null
        })}
      </div>
    </div>
  )
}

const CODE_BLOCK_REGEX = /```[\s\S]*?\n([\s\S]*?)```/g

function TextPart({
  text,
  isUser,
  onApplyMessage,
}: {
  text: string
  isUser: boolean
  onApplyMessage?: (text: string) => void
}) {
  const codeBlocks = extractCodeBlocks(text)
  const segments = splitByCodeBlocks(text)

  return (
    <div
      className={cn(
        'rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
        isUser
          ? 'bg-brand text-white rounded-br-md'
          : 'bg-muted/60 text-foreground rounded-bl-md',
      )}
    >
      {segments.map((segment, i) => {
        if (segment.type === 'text') {
          return <span key={i}>{segment.content}</span>
        }
        return (
          <CodeBlockWithApply
            key={i}
            code={codeBlocks[segment.blockIndex]}
            onApply={onApplyMessage}
          />
        )
      })}
    </div>
  )
}

function CodeBlockWithApply({
  code,
  onApply,
}: {
  code: string
  onApply?: (text: string) => void
}) {
  const [copied, setCopied] = useState(false)

  const handleApply = () => {
    onApply?.(code.trim())
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="my-2 rounded-lg bg-background/80 border border-border overflow-hidden">
      <pre className="px-3 py-2 text-xs whitespace-pre-wrap break-words">{code.trim()}</pre>
      {onApply && (
        <button
          type="button"
          onClick={handleApply}
          className="flex w-full items-center justify-center gap-1.5 border-t border-border px-3 py-1.5 text-xs font-medium text-brand hover:bg-brand/5 transition-colors"
        >
          {copied ? (
            <>
              <Check className="size-3" /> Applied!
            </>
          ) : (
            <>
              <Copy className="size-3" /> Use this message
            </>
          )}
        </button>
      )}
    </div>
  )
}

function extractCodeBlocks(text: string): string[] {
  const blocks: string[] = []
  let match
  const regex = new RegExp(CODE_BLOCK_REGEX.source, 'g')
  while ((match = regex.exec(text)) !== null) {
    blocks.push(match[1])
  }
  return blocks
}

type Segment = { type: 'text'; content: string } | { type: 'code'; blockIndex: number }

function splitByCodeBlocks(text: string): Segment[] {
  const segments: Segment[] = []
  let lastIndex = 0
  let blockIndex = 0
  const regex = new RegExp(CODE_BLOCK_REGEX.source, 'g')
  let match

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) })
    }
    segments.push({ type: 'code', blockIndex })
    blockIndex++
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) })
  }

  return segments
}
