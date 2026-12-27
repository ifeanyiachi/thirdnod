import { useRef, useEffect, useState } from 'react'
import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage, isToolUIPart, getToolName } from 'ai'
import { X, Send, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Spinner } from '@/components/ui/spinner'
import { ChatMessage } from './chat-message'
import type { GiftItem } from '@/lib/gift-cart.types'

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

/** A refused request arrives as the API's JSON; the words to show are inside it. */
function chatErrorText(error: Error): string {
  const fallback = 'Something went wrong. Please try again.'
  if (!error.message.startsWith('{')) return error.message || fallback
  try {
    return (JSON.parse(error.message) as { error?: { message?: string } }).error?.message ?? fallback
  } catch {
    return fallback
  }
}

export function AiChatWidget({
  nodContext,
  onApplyMessage,
  onAddGiftItem,
  prompt,
  placement,
  greeting,
  sessionMessageLimit,
  onClose,
}: {
  nodContext?: { message: string; recipientName: string; giftItems: GiftItem[] }
  onApplyMessage?: (text: string) => void
  onAddGiftItem?: (item: GiftItem) => void
  /** Sent once per `key`, as if the user had typed it. */
  prompt?: { key: number; text: string }
  placement: string
  greeting: string
  sessionMessageLimit: number | null
  onClose: () => void
}) {
  const [input, setInput] = useState('')
  const [sessionCount, setSessionCount] = useState(0)
  const scrollRef = useRef<HTMLDivElement>(null)
  const appliedToolCallIds = useRef(new Set<string>())

  const initialMessages: UIMessage[] = greeting
    ? [
        {
          id: 'greeting',
          role: 'assistant' as const,
          parts: [{ type: 'text' as const, text: greeting }],
        },
      ]
    : []

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({
      api: '/api/ai/chat',
      body: { nodContext, placement },
    }),
    messages: initialMessages,
  })

  useEffect(() => {
    for (const msg of messages) {
      if (msg.role !== 'assistant') continue
      for (const part of msg.parts) {
        if (!isToolUIPart(part)) continue
        if (getToolName(part) !== 'addGiftToNod') continue
        const p = part as { state?: string; toolCallId?: string; output?: unknown }
        if (p.state !== 'output-available' || !p.toolCallId) continue
        if (appliedToolCallIds.current.has(p.toolCallId)) continue
        appliedToolCallIds.current.add(p.toolCallId)
        onAddGiftItem?.(p.output as GiftItem)
      }
    }
  }, [messages, onAddGiftItem])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const isStreaming = status === 'streaming' || status === 'submitted'
  const sessionLimitReached =
    sessionMessageLimit !== null && sessionCount >= sessionMessageLimit

  const sentPromptKey = useRef<number | null>(null)
  useEffect(() => {
    if (!prompt || sentPromptKey.current === prompt.key) return
    if (isStreaming || sessionLimitReached) return
    sentPromptKey.current = prompt.key
    sendMessage({ text: prompt.text })
    setSessionCount((c) => c + 1)
  }, [prompt, isStreaming, sessionLimitReached, sendMessage])

  const handleSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const trimmed = input.trim()
    if (!trimmed || isStreaming || sessionLimitReached) return

    sendMessage({ text: trimmed })
    setInput('')
    setSessionCount((c) => c + 1)
  }

  const handleAddGift = (product: ProductResult) => {
    onAddGiftItem?.({
      id: crypto.randomUUID(),
      productId: product.id,
      productName: product.name,
      productSlug: product.slug,
      imageUrl: product.primaryImageUrl,
      currencyCode: product.currencyCode,
      unitPrice: product.salePrice ?? product.basePrice,
      originalPrice: product.salePrice ? product.basePrice : null,
      variantId: null,
      variantName: null,
      quantity: 1,
    })
  }

  const displayMessages = messages.filter((m) => m.id !== 'greeting' || m.role === 'assistant')

  return (
    <div className="fixed bottom-4 right-4 z-[9999] flex flex-col w-[380px] max-w-[calc(100vw-2rem)] h-[560px] max-h-[calc(100vh-2rem)] rounded-2xl border border-border bg-card shadow-2xl animate-in slide-in-from-bottom-4 fade-in duration-300">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex size-7 items-center justify-center rounded-full bg-brand/10 text-brand-strong">
            <svg className="size-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z" />
            </svg>
          </div>
          <div>
            <p className="text-body font-semibold text-foreground">Nod Assistant</p>
            <p className="text-caption text-muted-foreground">Message & gift help</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {displayMessages.map((message) => (
          <ChatMessage
            key={message.id}
            message={message}
            onApplyMessage={onApplyMessage}
            onAddGift={handleAddGift}
          />
        ))}
        {isStreaming && messages[messages.length - 1]?.role === 'user' && (
          <div className="flex items-center gap-2 text-caption text-muted-foreground">
            <Spinner size="sm" />
            <span>Thinking...</span>
          </div>
        )}
        {error && (
          <div className="flex items-center gap-2 rounded-lg bg-destructive/10 px-3 py-2 text-caption text-destructive">
            <AlertCircle className="size-3.5 shrink-0" />
            <span>{chatErrorText(error)}</span>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="border-t border-border px-3 py-3">
        {sessionLimitReached ? (
          <p className="text-center text-caption text-muted-foreground py-1">
            Message limit reached for this session.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSubmit(e)
                }
              }}
              placeholder="Ask about messages or gifts..."
              rows={1}
              className={cn(
                'flex-1 resize-none rounded-xl border border-input bg-background px-3 py-2 text-body',
                'placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-brand/20 focus:border-brand',
                'max-h-24 min-h-[38px]',
              )}
            />
            <button
              type="submit"
              disabled={!input.trim() || isStreaming}
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                input.trim() && !isStreaming
                  ? 'bg-brand text-white hover:bg-brand/90'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {isStreaming ? <Spinner size="sm" /> : <Send className="size-4" />}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
