import { useState } from 'react'
import { ArrowUp, Undo2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Spinner } from '@/components/ui/spinner'
import { enhanceMessage } from '@/lib/ai-agent.functions'
import { fieldClass } from '@/components/ui/input'
import { chipVariants } from '@/components/ui/chip'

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
          <p className="text-eyebrow uppercase text-muted-foreground">
            Rewrite what I have
          </p>
          {canUndo && (
            <button
              type="button"
              onClick={() => {
                onMessageChange(previous.before)
                setPrevious(null)
              }}
              className="flex items-center gap-1 text-caption font-medium text-brand-strong hover:underline"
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
              className={chipVariants()}
            >
              {loadingTone === tone.value && <Spinner size="sm" />}
              {tone.label}
            </button>
          ))}
        </div>
        {isEmpty && <p className="mt-2 text-caption text-muted-foreground">Write something first, then pick a tone.</p>}
        {error && <p role="alert" className="mt-2 text-caption text-destructive">{error}</p>}
      </div>

      {onAsk && (
        <form onSubmit={ask}>
          <label htmlFor="help-me-write-ask" className="text-eyebrow uppercase text-muted-foreground">
            Or ask for help
          </label>
          <div className="mt-2 flex items-center gap-2">
            <input
              id="help-me-write-ask"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={500}
              placeholder="e.g. Make it about their kindness"
              className={cn(fieldClass, 'flex-1 rounded-full')}
            />
            <button
              type="submit"
              disabled={!question.trim()}
              aria-label="Ask"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-opacity disabled:opacity-40"
            >
              <ArrowUp className="size-4" />
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
