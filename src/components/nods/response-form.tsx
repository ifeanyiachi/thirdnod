import { useState } from 'react'
import { MessageCircle, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { addNodResponse } from '@/lib/reactions.functions'

type ResponseFormProps = {
  nodId: string
  onSubmitted: () => void
  variant?: 'inline' | 'pill'
}

export function ResponseForm({ nodId, onSubmitted, variant = 'inline' }: ResponseFormProps) {
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!body.trim() || submitting) return
    setSubmitting(true)
    try {
      await addNodResponse({ data: { nodId, responseBody: body.trim() } })
      setBody('')
      setExpanded(false)
      onSubmitted()
    } catch {
      // ignore
    } finally {
      setSubmitting(false)
    }
  }

  if (!expanded) {
    if (variant === 'pill') {
      return (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          className="rounded-full bg-white px-4 py-2 text-body text-muted-foreground shadow-sm transition-colors hover:bg-white/90"
        >
          Write a response...
        </button>
      )
    }
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex items-center gap-1.5 text-caption text-muted-foreground transition-colors hover:text-foreground"
      >
        <MessageCircle className="size-3.5" />
        Write a response
      </button>
    )
  }

  if (variant === 'pill') {
    return (
      <form onSubmit={handleSubmit} className="w-full space-y-2">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={2000}
          rows={3}
          className="w-full resize-none rounded-xl bg-white px-4 py-3 text-body text-foreground shadow-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-brand/30"
          placeholder="Write a response..."
          autoFocus
        />
        <div className="flex items-center justify-between">
          <span className="text-micro tabular-nums text-foreground/40">
            {body.length}/2000
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-full"
              onClick={() => { setExpanded(false); setBody('') }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="brand"
              size="sm"
              className="rounded-full"
              disabled={!body.trim() || submitting}
            >
              {submitting ? 'Sending...' : 'Send'}
            </Button>
          </div>
        </div>
      </form>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write a response..."
          maxLength={2000}
          rows={3}
          autoFocus
          className="w-full resize-none border-0 bg-transparent px-4 pt-3 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
        />
        <div className="flex items-center justify-between border-t border-border px-3 py-2">
          <span className="text-micro tabular-nums text-muted-foreground">
            {body.length}/2000
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="xs"
              onClick={() => { setExpanded(false); setBody('') }}
            >
              Cancel
            </Button>
            <Button
              variant="brand"
              size="xs"
              type="submit"
              disabled={!body.trim() || submitting}
            >
              <Send className="size-3" />
              {submitting ? 'Sending...' : 'Send'}
            </Button>
          </div>
        </div>
      </div>
    </form>
  )
}
