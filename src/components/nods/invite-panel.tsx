import { useState } from 'react'
import { Plus, X, Mail, MessageSquare, Send, ExternalLink, Check } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { inviteContributors } from '@/lib/group-nods.functions'

/**
 * The bulk-invite block: a ＋-line list where each line is a name + a single
 * contact that auto-detects as email or WhatsApp. Sends all at once — emails go
 * out immediately; WhatsApp invites come back as wa.me deep-links the organizer
 * opens to forward. The shared invite link stays as a fallback elsewhere.
 */

type Line = { id: string; name: string; contact: string }
type InviteResult = Awaited<ReturnType<typeof inviteContributors>>['invited'][number]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function channelOf(contact: string): 'email' | 'whatsapp' | null {
  const c = contact.trim()
  if (!c) return null
  return EMAIL_RE.test(c) ? 'email' : 'whatsapp'
}

export function InvitePanel({
  groupId,
  onInvited,
}: {
  groupId: string
  onInvited?: (invited: InviteResult[]) => void
}) {
  const [lines, setLines] = useState<Line[]>([
    { id: crypto.randomUUID(), name: '', contact: '' },
  ])
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<InviteResult[] | null>(null)

  const ready = lines.filter((l) => l.name.trim() && l.contact.trim())

  const addLine = () =>
    setLines((prev) => [...prev, { id: crypto.randomUUID(), name: '', contact: '' }])
  const updateLine = (id: string, updates: Partial<Line>) =>
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...updates } : l)))
  const removeLine = (id: string) =>
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev))

  const handleSend = async () => {
    if (sending || ready.length === 0) return
    setError(null)
    setSending(true)
    try {
      const res = await inviteContributors({
        data: {
          groupId,
          people: ready.map((l) => ({ name: l.name.trim(), contact: l.contact.trim() })),
        },
      })
      setResults(res.invited)
      setLines([{ id: crypto.randomUUID(), name: '', contact: '' }])
      onInvited?.(res.invited)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send invites')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="space-y-3">
      {error && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-caption text-destructive">
          {error}
        </p>
      )}

      <div className="space-y-2">
        {lines.map((line) => {
          const channel = channelOf(line.contact)
          return (
            <div key={line.id} className="flex items-center gap-2">
              <input
                type="text"
                value={line.name}
                onChange={(e) => updateLine(line.id, { name: e.target.value })}
                placeholder="Name"
                className="w-28 shrink-0 rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
              />
              <div className="relative flex-1">
                <input
                  type="text"
                  value={line.contact}
                  onChange={(e) => updateLine(line.id, { contact: e.target.value })}
                  placeholder="Email or WhatsApp number"
                  className="w-full rounded-lg border border-border bg-transparent py-2 pl-3 pr-9 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
                />
                {channel && (
                  <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-muted-foreground">
                    {channel === 'email' ? <Mail className="size-4" /> : <MessageSquare className="size-4" />}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeLine(line.id)}
                aria-label="Remove line"
                disabled={lines.length === 1}
                className="shrink-0 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-30"
              >
                <X className="size-4" />
              </button>
            </div>
          )
        })}
      </div>

      <button
        type="button"
        onClick={addLine}
        className="flex items-center gap-1.5 text-caption font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <Plus className="size-3.5" />
        Add another
      </button>

      <Button
        onClick={handleSend}
        disabled={sending || ready.length === 0}
        className="h-10 w-full gap-1.5 rounded-full bg-brand text-body font-medium text-white hover:bg-brand/90"
      >
        {sending ? (
          <>
            <Spinner size="sm" />
            Sending&hellip;
          </>
        ) : (
          <>
            <Send className="size-4" />
            {ready.length > 0 ? `Send ${ready.length} invite${ready.length === 1 ? '' : 's'}` : 'Send invites'}
          </>
        )}
      </Button>

      {/* Results — confirm emails sent, surface WhatsApp deep-links to open */}
      {results && results.length > 0 && (
        <div className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3">
          {results.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 text-caption">
              <span className="flex min-w-0 items-center gap-1.5">
                {r.channel === 'email' ? <Mail className="size-3.5 shrink-0 text-muted-foreground" /> : <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" />}
                <span className="truncate font-medium text-foreground">{r.name}</span>
              </span>
              {r.alreadyInvited ? (
                <span className="shrink-0 text-muted-foreground">Already invited</span>
              ) : r.channel === 'email' ? (
                <span className={cn('flex shrink-0 items-center gap-1', r.emailSent ? 'text-gather-ink-soft' : 'font-medium text-gather-accent')}>
                  {r.emailSent ? <><Check className="size-3.5" /> Email sent</> : 'Email failed'}
                </span>
              ) : r.whatsappUrl ? (
                <a
                  href={r.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex shrink-0 items-center gap-1 font-medium text-brand-strong hover:underline"
                >
                  Open WhatsApp <ExternalLink className="size-3" />
                </a>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
