import { useCallback, useEffect, useRef, useState } from 'react'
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
  load: () => Promise<{ reactions: ReactionSummary[]; responses: NodResponse[]; currentUserId: string | null; canInteract: boolean }>
  toggle: (emoji: string) => Promise<unknown>
  /** `guestName` only counts for someone without an account. */
  add: (body: string, guestName?: string) => Promise<unknown>
  remove: (responseId: string) => Promise<unknown>
}

/** Reactions + comments for one nod or group card, with optimistic reaction toggles. */
export function useInteractions(api: InteractionsApi) {
  const [reactions, setReactions] = useState<ReactionSummary[]>([])
  const [responses, setResponses] = useState<NodResponse[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [canInteract, setCanInteract] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)
  const { load, toggle, add, remove } = api
  // Goes up with every tap, so a load that started before one can't undo it on screen.
  const taps = useRef(0)

  const reload = useCallback(async () => {
    const before = taps.current
    try {
      const data = await load()
      if (taps.current === before) setReactions(data.reactions)
      setResponses(data.responses)
      setCurrentUserId(data.currentUserId)
      setCanInteract(data.canInteract)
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
    if (!canInteract || toggling) return
    setToggling(emoji)
    taps.current++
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
      taps.current++
    } catch {
      reload()
    } finally {
      setToggling(null)
    }
  }

  const post = async (body: string, guestName?: string) => {
    await add(body, guestName)
    await reload()
  }

  const deleteResponse = async (id: string) => {
    await remove(id)
    await reload()
  }

  return { reactions, responses, currentUserId, canInteract, loaded, toggleReaction, post, deleteResponse }
}

/** Log in, then come back to this page. */
function useLoginHref() {
  const { href } = useLocation()
  return `/login?redirect=${encodeURIComponent(href)}`
}

export function ReactionsPanel({
  reactions,
  canInteract,
  onToggle,
  wide = false,
}: {
  reactions: ReactionSummary[]
  canInteract: boolean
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
              disabled={!canInteract}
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
        {canInteract ? (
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
  signedIn,
  canInteract,
  placeholder,
  onPost,
  onDelete,
  className,
}: {
  responses: NodResponse[]
  signedIn: boolean
  canInteract: boolean
  placeholder: string
  onPost: (body: string, guestName?: string) => Promise<void>
  onDelete: (id: string) => Promise<void>
  className?: string
}) {
  const loginHref = useLoginHref()
  const [newestFirst, setNewestFirst] = useState(false)
  const [draft, setDraft] = useState('')
  const [guestName, setGuestName] = useState('')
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
      await onPost(body, signedIn ? undefined : guestName.trim() || undefined)
      setDraft('')
    } catch (err) {
      const tooMany = err instanceof Error && err.message.startsWith('Too many requests')
      setError(
        tooMany
          ? 'You’ve posted a lot of comments. Try again in a few minutes.'
          : 'Your comment could not be posted. Try again.',
      )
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

      {canInteract ? (
        <form onSubmit={submit} className="flex items-start gap-3">
          <Avatar name={signedIn ? 'You' : guestName || 'Guest'} size="lg" className="bg-border text-ink-soft" />
          <div className="flex min-w-0 flex-1 flex-col gap-2.5">
            {!signedIn && (
              <>
                <label htmlFor="pb-guest-name" className="sr-only">
                  Your name (optional)
                </label>
                <input
                  id="pb-guest-name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Your name (optional)"
                  className="rounded-[14px] border border-border bg-background px-3.5 py-3 text-body-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50"
                />
              </>
            )}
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
            <div className="flex flex-wrap items-center justify-end gap-3">
              {!signedIn && (
                <p className="m-0 mr-auto text-body-sm text-ink-soft">
                  Have an account?{' '}
                  <a href={loginHref} className="font-semibold">
                    Log in
                  </a>
                </p>
              )}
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
              {c.isGuest && (
                <span className="rounded-full bg-secondary px-2 py-[3px] text-eyebrow uppercase text-ink-soft">Guest</span>
              )}
              {c.createdAt && <span className="text-body-sm text-muted-foreground">· {formatRelativeDate(c.createdAt)}</span>}
              {c.canDelete && (
                <DeleteCommentButton mine={c.isMine} author={c.userName ?? 'Someone'} onDelete={() => onDelete(c.id)} />
              )}
            </div>
            <p className="m-0 whitespace-pre-wrap break-words text-body-lg leading-relaxed text-foreground">{c.responseBody}</p>
          </div>
        </div>
      ))}
    </section>
  )
}

/** Deletes your own comment at once; someone else's only after a second tap, since it can't be undone. */
export function DeleteCommentButton({ mine, author, onDelete }: { mine: boolean; author: string; onDelete: () => Promise<unknown> }) {
  const [state, setState] = useState<'idle' | 'confirm' | 'deleting' | 'failed'>('idle')

  const run = async () => {
    setState('deleting')
    try {
      await onDelete()
    } catch {
      setState('failed')
    }
  }

  if (state === 'confirm') {
    return (
      <span className="ml-auto inline-flex items-center gap-1 text-body-sm">
        <button
          type="button"
          autoFocus
          onClick={run}
          aria-label={`Delete the comment from ${author} for good`}
          className="rounded-full px-2.5 py-1.5 font-semibold text-destructive-strong hover:bg-secondary"
        >
          Delete
        </button>
        <button
          type="button"
          onClick={() => setState('idle')}
          className="rounded-full px-2.5 py-1.5 font-semibold text-ink-soft hover:bg-secondary"
        >
          Keep
        </button>
      </span>
    )
  }

  return (
    <span className="ml-auto inline-flex items-center gap-2">
      {state === 'failed' && (
        <span role="alert" className="text-body-sm text-destructive-strong">
          Couldn't delete. Try again.
        </span>
      )}
      <button
        type="button"
        aria-label={mine ? 'Delete your comment' : `Delete the comment from ${author}`}
        disabled={state === 'deleting'}
        onClick={mine ? run : () => setState('confirm')}
        className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-brand-strong"
      >
        <Trash2 className="size-3.5" />
      </button>
    </span>
  )
}

/** The dark "Got someone to thank?" card. */
/** `fromNodId`: the nod page this sits on, recorded as the new nod's source. */
export function SendANodCard({ fromNodId }: { fromNodId?: string } = {}) {
  return (
    <section className="flex flex-col gap-3 rounded-2xl bg-foreground p-6 text-background">
      <p className="m-0 text-headline font-bold">Got someone to thank?</p>
      <p className="m-0 text-body-lg leading-relaxed text-paper-edge">
        Pick a background, a paper and a font, then send it.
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
        Send a nod
      </Link>
    </section>
  )
}
