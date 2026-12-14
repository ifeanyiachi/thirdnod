import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from '@tanstack/react-router'
import { Trash2 } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { ALLOWED_EMOJIS, type NodResponse, type ReactionSummary } from '@/lib/reactions.functions'
import { cn, formatRelativeDate } from '@/lib/utils'

const EMOJI_NAMES: Record<string, string> = {
  '❤️': 'Love',
  '😊': 'Smile',
  '🎉': 'Celebrate',
  '👏': 'Applause',
  '🙏': 'Thanks',
  '😍': 'Adore',
}

type InteractionsApi = {
  load: () => Promise<{ reactions: ReactionSummary[]; responses: NodResponse[]; currentUserId: string | null }>
  toggle: (emoji: string) => Promise<unknown>
  add: (body: string) => Promise<unknown>
  remove: (responseId: string) => Promise<unknown>
}

/** Reactions + comments for one nod or group card, with optimistic reaction toggles. */
export function useInteractions(api: InteractionsApi) {
  const [reactions, setReactions] = useState<ReactionSummary[]>([])
  const [responses, setResponses] = useState<NodResponse[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)
  const { load, toggle, add, remove } = api

  const reload = useCallback(async () => {
    try {
      const data = await load()
      setReactions(data.reactions)
      setResponses(data.responses)
      setCurrentUserId(data.currentUserId)
    } catch {
      // interactions are non-critical
    } finally {
      setLoaded(true)
    }
  }, [load])

  useEffect(() => {
    reload()
  }, [reload])

  const toggleReaction = async (emoji: string) => {
    if (!currentUserId || toggling) return
    setToggling(emoji)
    setReactions((prev) => {
      const existing = prev.find((r) => r.emoji === emoji)
      if (existing?.userReacted) {
        return prev
          .map((r) => (r.emoji === emoji ? { ...r, count: r.count - 1, userReacted: false } : r))
          .filter((r) => r.count > 0)
      }
      if (existing) return prev.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, userReacted: true } : r))
      return [...prev, { emoji, count: 1, userReacted: true }]
    })
    try {
      await toggle(emoji)
    } catch {
      reload()
    } finally {
      setToggling(null)
    }
  }

  const post = async (body: string) => {
    await add(body)
    await reload()
  }

  const deleteResponse = async (id: string) => {
    await remove(id)
    await reload()
  }

  return { reactions, responses, currentUserId, loaded, toggleReaction, post, deleteResponse }
}

/** Log in, then come back to this page. */
function useLoginHref() {
  const { pathname } = useLocation()
  return `/login?redirect=${encodeURIComponent(pathname)}`
}

export function ReactionsPanel({
  reactions,
  signedIn,
  onToggle,
  wide = false,
}: {
  reactions: ReactionSummary[]
  signedIn: boolean
  onToggle: (emoji: string) => void
  /** One row across the page instead of a 3-column block. */
  wide?: boolean
}) {
  const loginHref = useLoginHref()
  const total = reactions.reduce((sum, r) => sum + r.count, 0)
  return (
    <section
      aria-labelledby="pb-reactions"
      className="flex flex-col gap-4 rounded-2xl bg-background p-6 shadow-[0_1px_0_#d8cab9]"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="pb-reactions" className="m-0 text-headline font-bold leading-none">
          Reactions
        </h2>
        <span className="text-body-sm text-ink-soft">{total} total</span>
      </div>
      <div
        className={cn(
          'grid gap-3',
          wide ? 'grid-cols-[repeat(auto-fit,minmax(96px,1fr))]' : 'grid-cols-3',
        )}
      >
        {ALLOWED_EMOJIS.map((emoji) => {
          const r = reactions.find((x) => x.emoji === emoji)
          const count = r?.count ?? 0
          const on = !!r?.userReacted
          const name = EMOJI_NAMES[emoji] ?? emoji
          return (
            <button
              key={emoji}
              type="button"
              aria-pressed={on}
              aria-label={`${name}, ${count}${on ? ', you reacted' : ''}`}
              disabled={!signedIn}
              onClick={() => onToggle(emoji)}
              className={cn(
                'flex flex-col items-center gap-1 rounded-[14px] border-2 border-dashed px-1 py-3 transition-transform enabled:hover:scale-105 disabled:cursor-default',
                on ? 'border-brand bg-brand-soft text-brand-deep' : 'border-paper-edge bg-white text-foreground',
              )}
            >
              <span aria-hidden="true" className="text-headline leading-none font-normal">
                {emoji}
              </span>
              <span className="text-body font-bold tabular-nums">{count}</span>
            </button>
          )
        })}
      </div>
      <p className="m-0 text-body-sm text-ink-soft">
        {signedIn ? (
          'Tap to react. Tap again to take it back.'
        ) : (
          <>
            <a href={loginHref} className="font-semibold">
              Log in
            </a>{' '}
            to react.
          </>
        )}
      </p>
    </section>
  )
}

export function CommentThread({
  responses,
  currentUserId,
  placeholder,
  onPost,
  onDelete,
  className,
}: {
  responses: NodResponse[]
  currentUserId: string | null
  placeholder: string
  onPost: (body: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  className?: string
}) {
  const loginHref = useLoginHref()
  const [newestFirst, setNewestFirst] = useState(false)
  const [draft, setDraft] = useState('')
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const ordered = newestFirst ? [...responses].reverse() : responses
  const n = responses.length

  const submit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    const body = draft.trim()
    if (!body || posting) return
    setPosting(true)
    setError(null)
    try {
      await onPost(body)
      setDraft('')
    } catch {
      setError('Your comment could not be posted. Try again.')
    } finally {
      setPosting(false)
    }
  }

  const tab = (active: boolean) =>
    cn(
      'rounded-full px-3.5 py-2.5 text-body-sm font-semibold',
      active ? 'bg-white text-foreground shadow-[0_1px_2px_rgba(30,26,23,0.12)]' : 'text-ink-soft',
    )

  return (
    <section
      aria-labelledby="pb-comments"
      className={cn(
        'flex flex-col gap-5 rounded-[22px] border border-border bg-white px-[clamp(20px,4vw,36px)] py-6',
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="pb-comments" className="m-0 text-title font-bold">
          {n} {n === 1 ? 'comment' : 'comments'}
        </h2>
        <div role="group" aria-label="Order comments" className="flex rounded-full bg-secondary p-1">
          <button type="button" aria-pressed={!newestFirst} onClick={() => setNewestFirst(false)} className={tab(!newestFirst)}>
            Oldest
          </button>
          <button type="button" aria-pressed={newestFirst} onClick={() => setNewestFirst(true)} className={tab(newestFirst)}>
            Newest
          </button>
        </div>
      </div>

      {currentUserId ? (
        <form onSubmit={submit} className="flex items-start gap-3">
          <Avatar name="You" size="lg" className="bg-border text-ink-soft" />
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            <label htmlFor="pb-draft" className="sr-only">
              Write a comment
            </label>
            <textarea
              id="pb-draft"
              rows={2}
              maxLength={2000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={placeholder}
              className="resize-y rounded-[14px] border border-border bg-background px-3.5 py-3 text-body-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
            />
            {error && (
              <p role="alert" className="m-0 text-body-sm text-brand-strong">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={!draft.trim() || posting}
                className="rounded-full bg-brand px-5 py-3 text-body font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {posting ? 'Posting…' : 'Comment'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <p className="m-0 rounded-[14px] bg-background px-4 py-3.5 text-body-lg text-ink-soft">
          <a href={loginHref} className="font-semibold">
            Log in
          </a>{' '}
          to leave a comment.
        </p>
      )}

      {ordered.map((c) => (
        <div key={c.id} className="flex gap-3 border-t border-border pt-[18px]">
          <Avatar src={c.userImage} name={c.userName ?? 'Someone'} size="lg" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="text-body-lg">{c.userName ?? 'Someone'}</strong>
              {c.isRecipient && (
                <span className="rounded-full bg-brand-soft px-2 py-[3px] text-eyebrow uppercase text-brand-deep">
                  Recipient
                </span>
              )}
              {c.createdAt && <span className="text-body-sm text-muted-foreground">· {formatRelativeDate(c.createdAt)}</span>}
              {currentUserId && c.userId === currentUserId && (
                <DeleteButton onDelete={() => onDelete(c.id)} />
              )}
            </div>
            <p className="m-0 whitespace-pre-wrap break-words text-body-lg leading-relaxed text-foreground">{c.responseBody}</p>
          </div>
        </div>
      ))}
    </section>
  )
}

function DeleteButton({ onDelete }: { onDelete: () => Promise<void> }) {
  const [deleting, setDeleting] = useState(false)
  return (
    <button
      type="button"
      aria-label="Delete your comment"
      disabled={deleting}
      onClick={async () => {
        setDeleting(true)
        try {
          await onDelete()
        } catch {
          setDeleting(false)
        }
      }}
      className="ml-auto inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-brand-strong"
    >
      <Trash2 className="size-3.5" />
    </button>
  )
}

/** The dark "Got someone to thank?" card. */
/** `fromNodId`: the nod page this sits on, recorded as the new nod's source. */
export function PinANodCard({ fromNodId }: { fromNodId?: string } = {}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-foreground p-6 text-background">
      <p className="m-0 text-headline font-bold">Got someone to thank?</p>
      <p className="m-0 text-body-lg leading-relaxed text-paper-edge">
        Pick a background, a paper and a font, then pin it here.
      </p>
      <Link
        to="/nods/new"
        search={{
          draftId: undefined,
          fromCart: undefined,
          recipientName: undefined,
          recipientEmail: undefined,
          ...(fromNodId ? { fromNod: fromNodId } : {}),
        }}
        className="self-start rounded-full bg-highlight px-[22px] py-[13px] text-body-lg font-semibold text-foreground no-underline"
      >
        Pin a nod
      </Link>
    </section>
  )
}
