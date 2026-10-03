import { useState } from 'react'
import { ArrowUp, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Spinner } from '@/components/ui/spinner'
import { enhanceMessage } from '@/lib/ai-agent.functions'

const TONES = [
  { value: 'warm', label: 'Warm' },
  { value: 'heartfelt', label: 'Heartfelt' },
  { value: 'playful', label: 'Playful' },
  { value: 'poetic', label: 'Poetic' },
  { value: 'professional', label: 'Professional' },
  { value: 'concise', label: 'Shorter' },
] as const

/**
 * Rewrite the message in a tone (with Undo), or ask the writing assistant,
 * which opens the chat with the draft loaded.
 */
export function HelpMeWrite({
  message,
  onMessageChange,
  onAsk,
}: {
  message: string
  onMessageChange: (text: string) => void
  /** Omit when the chat assistant isn't available here. */
  onAsk?: (question: string) => void
}) {
  const [loadingTone, setLoadingTone] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  // The text before the last rewrite, for Undo. Cleared once it no longer matches.
  const [previous, setPrevious] = useState<{ before: string; after: string } | null>(null)
  const [question, setQuestion] = useState('')
  const isEmpty = !message.trim()
  const canUndo = previous !== null && previous.after === message

  const rewrite = async (tone: string) => {
    setLoadingTone(tone)
    setError(null)
    try {
      const result = await enhanceMessage({ data: { message: message.trim(), tone } })
      if (result.enhanced) {
        setPrevious({ before: message, after: result.enhanced })
        onMessageChange(result.enhanced)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t rewrite your message')
    } finally {
      setLoadingTone(null)
    }
  }

  const ask = (e: { preventDefault: () => void }) => {
    e.preventDefault()
    const trimmed = question.trim()
    if (!trimmed || !onAsk) return
    onAsk(trimmed)
    setQuestion('')
  }

  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Rewrite what I have
          </p>
          {canUndo && (
            <button
              type="button"
              onClick={() => {
                onMessageChange(previous.before)
                setPrevious(null)
              }}
              className="flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <Undo2 className="size-3.5" />
              Undo
            </button>
          )}
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {TONES.map((tone) => (
            <button
              key={tone.value}
              type="button"
              disabled={isEmpty || loadingTone !== null}
              onClick={() => rewrite(tone.value)}
              className={cn(
                'flex h-9 items-center justify-center gap-1.5 rounded-full border border-border bg-white text-sm text-foreground transition-colors',
                isEmpty || loadingTone !== null
                  ? 'cursor-not-allowed opacity-50'
                  : 'hover:border-brand/40 hover:bg-brand/5',
              )}
            >
              {loadingTone === tone.value && <Spinner size="sm" />}
              {tone.label}
            </button>
          ))}
        </div>
        {isEmpty && <p className="mt-2 text-xs text-muted-foreground">Write something first, then pick a tone.</p>}
        {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      </div>

      {onAsk && (
        <form onSubmit={ask}>
          <label htmlFor="help-me-write-ask" className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Or ask for help
          </label>
          <div className="mt-2 flex items-center gap-2">
            <input
              id="help-me-write-ask"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={500}
              placeholder="e.g. Make it about their kindness"
              className="h-10 min-w-0 flex-1 rounded-full border border-border bg-white px-4 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-brand/40"
            />
            <button
              type="submit"
              disabled={!question.trim()}
              aria-label="Ask"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-opacity disabled:opacity-40"
            >
              <ArrowUp className="size-4" />
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
