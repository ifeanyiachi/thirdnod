import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, useEffect, useRef, useCallback } from 'react'
import { Check, ChevronLeft, ChevronRight, Heart, RotateCcw, Send } from 'lucide-react'
import { getPublishedGroupNod } from '@/lib/group-publish.functions'
import {
  getRevealInteractions,
  thankEveryone,
  toggleRevealReaction,
  type RevealReaction,
} from '@/lib/group-reveal.functions'
import {
  GUEST_KEY_PATTERN,
  PANEL,
  REVEAL_REACTIONS,
  backdropTone,
  introSeenKey,
} from '@/lib/group-reveal'
import { GatheringSurface, type GatheringSeat } from '@/components/nods/gathering-surface'
import { GroupCover, useCoverFont } from '@/components/nods/group-cover'
import { Avatar } from '@/components/ui/avatar'
import { getOccasion, type OccasionKey } from '@/lib/occasions'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/n/group/$groupId')({
  loader: ({ params }) => getPublishedGroupNod({ data: params.groupId }),
  pendingComponent: () => <div className="gathering-surface fixed inset-0" />,
  head: ({ loaderData }) => {
    const title = loaderData?.group?.title
      ? `${loaderData.group.title} — Thirdnod`
      : 'Group card — Thirdnod'
    const description = loaderData?.recipientName
      ? `A group card for ${loaderData.recipientName}`
      : 'A group card shared via Thirdnod'

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'article' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
    }
  },
  component: GroupCardRevealPage,
})

type RevealData = NonNullable<Awaited<ReturnType<typeof getPublishedGroupNod>>>
type RevealCard = RevealData['cards'][number]

/**
 * Tracks the user's reduced-motion preference so the cover opening and the
 * card slides can swap their travel for an instant/cross-fade path.
 * SSR-safe: starts false, resolves in an effect.
 */
function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

const GUEST_KEY_STORAGE = 'thirdnod:guest-key'

/**
 * A random key this browser keeps so a guest can undo their own reaction (B7).
 * Falls back to a per-visit key when storage is blocked.
 */
function useGuestKey(): string | null {
  const [key, setKey] = useState<string | null>(null)
  useEffect(() => {
    const make = () => crypto.randomUUID()
    let k: string | null = null
    try {
      k = localStorage.getItem(GUEST_KEY_STORAGE)
      if (!k || !GUEST_KEY_PATTERN.test(k)) {
        k = make()
        localStorage.setItem(GUEST_KEY_STORAGE, k)
      }
    } catch {
      k = k && GUEST_KEY_PATTERN.test(k) ? k : make()
    }
    setKey(k)
  }, [])
  return key
}

// --- Cover (the envelope, drawn as the card's own cover — U5) ---

function CoverReveal({
  data,
  peopleCount,
  onOpen,
}: {
  data: RevealData
  peopleCount: number
  onOpen: () => void
}) {
  const [opening, setOpening] = useState(false)
  const reducedMotion = usePrefersReducedMotion()

  const handleOpen = () => {
    setOpening(true)
    if (reducedMotion) {
      onOpen()
      return
    }
    setTimeout(onOpen, 650)
  }

  return (
    <div
      className="gathering-surface fixed inset-0 flex items-center justify-center overflow-y-auto px-5 py-10"
      data-occasion={data.occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      <div
        className={cn(
          'flex w-full max-w-sm flex-col items-center transition-all duration-700 motion-reduce:transition-none',
          opening && 'scale-105 opacity-0',
        )}
      >
        <GroupCover
          occasion={data.occasion}
          cover={data.cover}
          recipientName={data.recipientName ?? ''}
          title={data.group.title}
          line={data.group.description}
          className="w-full py-12 shadow-[0_22px_50px_rgba(60,20,10,0.18)]"
        />

        <p className="mt-6 text-center text-sm text-[var(--gather-ink-soft)]">
          {peopleCount === 1 ? 'Someone signed this for you' : `${peopleCount} people signed this for you`}
        </p>

        <button
          type="button"
          onClick={handleOpen}
          disabled={opening}
          className="mt-5 flex h-12 w-full max-w-[240px] items-center justify-center rounded-full bg-[var(--gather-ink)] text-sm font-semibold text-[var(--gather-surface)] transition-all hover:opacity-90 active:scale-[0.98] disabled:pointer-events-none"
        >
          Open your card
        </button>

        <Branding className="mt-8 text-[var(--gather-ink-soft)]" />
      </div>
    </div>
  )
}

function Branding({ className }: { className?: string }) {
  return (
    <p className={cn('flex items-center gap-1.5 text-[11px]', className)}>
      Sent with <Heart className="size-3 fill-current" aria-label="love" /> via{' '}
      <Link to="/" className="font-semibold hover:underline">
        Thirdnod
      </Link>
    </p>
  )
}

// --- The cards ---

function GroupCardRevealPage() {
  const data = Route.useLoaderData()
  if (!data) {
    return (
      <div className="gathering-surface flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <h1 className="font-heading text-2xl font-normal text-[var(--gather-ink)]">Card not found</h1>
        <p className="mt-2 text-sm text-[var(--gather-ink-soft)]">
          This card may have been deleted, or it hasn't been sent yet.
        </p>
        <Link
          to="/"
          className="mt-6 rounded-full bg-[var(--gather-ink)] px-6 py-2 text-sm font-medium text-[var(--gather-surface)] hover:opacity-90"
        >
          Go home
        </Link>
      </div>
    )
  }
  return <Reveal data={data} />
}

function Reveal({ data }: { data: RevealData }) {
  const groupId = data.group.id
  const cards = data.cards
  const people = cards.filter((c) => !c.isCoverCard)
  const occasion = data.occasion

  // B11: the cover plays once per device; later visits open on the cards.
  const [phase, setPhase] = useState<'cover' | 'cards'>('cover')
  useEffect(() => {
    try {
      if (localStorage.getItem(introSeenKey(groupId))) setPhase('cards')
    } catch { /* storage blocked: play the intro */ }
  }, [groupId])

  const openCards = () => {
    setPhase('cards')
    try {
      localStorage.setItem(introSeenKey(groupId), new Date().toISOString())
    } catch { /* storage blocked: the intro plays again next time */ }
  }

  const guestKey = useGuestKey()
  const [reactions, setReactions] = useState<Record<string, RevealReaction[]>>({})
  const [thankYouNote, setThankYouNote] = useState<string | null>(null)
  const [interactionsLoaded, setInteractionsLoaded] = useState(false)
  // Cards reacted to while a load was in flight keep their newer local state.
  const touched = useRef(new Set<string>())

  useEffect(() => {
    if (phase !== 'cards' || !guestKey || interactionsLoaded) return
    touched.current.clear()
    getRevealInteractions({ data: { groupId, guestKey } })
      .then((res) => {
        setReactions((prev) => {
          const next = { ...res.reactions }
          for (const nodId of touched.current) {
            if (prev[nodId]) next[nodId] = prev[nodId]
            else delete next[nodId]
          }
          return next
        })
        setThankYouNote(res.thankYouNote)
      })
      .catch(() => { /* reactions are extras; the cards still read */ })
      .finally(() => setInteractionsLoaded(true))
  }, [phase, guestKey, groupId, interactionsLoaded])

  const handleReaction = useCallback(
    async (nodId: string, emoji: string) => {
      if (!guestKey) return
      touched.current.add(nodId)
      setReactions((prev) => {
        const list = prev[nodId] ?? []
        const existing = list.find((r) => r.emoji === emoji)
        const next = existing
          ? list
              .map((r) => (r.emoji === emoji ? { ...r, mine: !r.mine, count: r.count + (r.mine ? -1 : 1) } : r))
              .filter((r) => r.count > 0)
          : [...list, { emoji, count: 1, mine: true }]
        return { ...prev, [nodId]: next }
      })
      try {
        const res = await toggleRevealReaction({ data: { groupId, nodId, emoji, guestKey } })
        setReactions((prev) => ({ ...prev, [nodId]: res.reactions }))
      } catch {
        setInteractionsLoaded(false) // reload the real counts
      }
    },
    [groupId, guestKey],
  )

  if (phase === 'cover') {
    return <CoverReveal data={data} peopleCount={people.length} onOpen={openCards} />
  }

  return (
    <CardsView
      data={data}
      peopleCount={people.length}
      reactions={reactions}
      onReaction={handleReaction}
      thankYouNote={thankYouNote}
      onThanked={setThankYouNote}
      onReplay={() => setPhase('cover')}
      occasion={occasion}
    />
  )
}

function CardsView({
  data,
  peopleCount,
  reactions,
  onReaction,
  thankYouNote,
  onThanked,
  onReplay,
  occasion,
}: {
  data: RevealData
  peopleCount: number
  reactions: Record<string, RevealReaction[]>
  onReaction: (nodId: string, emoji: string) => void
  thankYouNote: string | null
  onThanked: (note: string) => void
  onReplay: () => void
  occasion: OccasionKey | null
}) {
  const cards = data.cards
  const totalSlides = cards.length + 1
  const reducedMotion = usePrefersReducedMotion()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [transitioning, setTransitioning] = useState(false)
  const [slideDirection, setSlideDirection] = useState<'left' | 'right' | null>(null)
  const touchStartX = useRef(0)
  const touchDeltaX = useRef(0)

  const isEndCard = currentIndex === cards.length
  const currentCard = isEndCard ? null : cards[currentIndex]

  const goTo = useCallback(
    (newIndex: number) => {
      if (transitioning) return
      if (newIndex < 0 || newIndex >= totalSlides || newIndex === currentIndex) return
      if (reducedMotion) {
        setCurrentIndex(newIndex)
        return
      }
      setSlideDirection(newIndex > currentIndex ? 'left' : 'right')
      setTransitioning(true)
      setTimeout(() => {
        setCurrentIndex(newIndex)
        setSlideDirection(null)
        setTransitioning(false)
      }, 300)
    },
    [currentIndex, transitioning, totalSlides, reducedMotion],
  )
  const goPrev = useCallback(() => goTo(currentIndex - 1), [goTo, currentIndex])
  const goNext = useCallback(() => goTo(currentIndex + 1), [goTo, currentIndex])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (e.key === 'ArrowLeft') goPrev()
      else if (e.key === 'ArrowRight') goNext()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [goPrev, goNext])

  // The card's own backdrop. Its tone picks the panel and chrome colours (U6).
  const image = currentCard ? (currentCard.swatch?.previewUrl ?? currentCard.background?.fileUrl ?? null) : null
  const colorHex = currentCard?.background?.colorHex ?? null
  const tone = currentCard ? backdropTone(colorHex, !!image) : 'pale'
  const backdrop: React.CSSProperties = image
    ? { backgroundImage: `url(${image})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : colorHex && currentCard
      ? { backgroundColor: colorHex }
      : { backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }
  const chrome = tone === 'dark' ? 'text-white' : 'text-[var(--gather-ink)]'
  const name = data.recipientName

  return (
    <div
      className="gathering-surface fixed inset-0 flex flex-col"
      data-occasion={occasion ?? undefined}
      data-tone={tone}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]!.clientX
        touchDeltaX.current = 0
      }}
      onTouchMove={(e) => {
        touchDeltaX.current = e.touches[0]!.clientX - touchStartX.current
      }}
      onTouchEnd={() => {
        if (touchDeltaX.current > 50) goPrev()
        else if (touchDeltaX.current < -50) goNext()
        touchDeltaX.current = 0
      }}
    >
      <div aria-hidden="true" className="absolute inset-0 transition-[background-color] duration-300" style={backdrop} />
      {/* Images can't be measured, so they always get a scrim and light chrome. */}
      {image && <div aria-hidden="true" className="absolute inset-0 bg-black/35" />}

      <header className={cn('relative z-10 px-14 pb-2 pt-6 text-center', chrome)}>
        <p className="text-[11px] font-semibold uppercase tracking-widest">
          {getOccasion(occasion)?.label ?? 'A card for you'}
        </p>
        <h1 className="mt-1 text-balance font-heading text-2xl font-normal leading-tight md:text-3xl">
          {name ? `${name}, ` : ''}
          {peopleCount === 1 ? (name ? 'someone' : 'Someone') : `${peopleCount} people`} signed this for you
        </h1>
        <button
          type="button"
          onClick={onReplay}
          className="absolute right-3 top-5 inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-medium hover:underline"
        >
          <RotateCcw className="size-3.5" />
          Replay
        </button>
      </header>

      <main className="relative z-10 flex flex-1 flex-col overflow-y-auto px-4 py-4">
        <div
          className={cn(
            'm-auto flex w-full max-w-lg flex-col items-center transition-all duration-300 ease-out',
            slideDirection === 'left' && '-translate-x-12 opacity-0',
            slideDirection === 'right' && 'translate-x-12 opacity-0',
          )}
        >
          {isEndCard ? (
            <EndCard
              occasion={occasion}
              people={cards.filter((c) => !c.isCoverCard)}
              recipientName={name}
              collectiveGift={data.collectiveGift}
            />
          ) : currentCard ? (
            <>
              <CardPanel card={currentCard} tone={tone} />
              <ReactionChips
                reactions={reactions[currentCard.nodId] ?? []}
                tone={tone}
                onReact={(emoji) => onReaction(currentCard.nodId, emoji)}
              />
            </>
          ) : null}
        </div>
      </main>

      <nav aria-label="Cards" className={cn('relative z-10 flex items-center justify-center gap-3 pb-3', chrome)}>
        <button
          type="button"
          onClick={goPrev}
          disabled={currentIndex === 0}
          aria-label="Previous card"
          className={cn(chipBase(tone), 'size-11 justify-center p-0 disabled:opacity-30')}
        >
          <ChevronLeft className="size-5" />
        </button>
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex items-center gap-1.5">
            {Array.from({ length: totalSlides }, (_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={idx === cards.length ? 'Go to the last page' : `Go to card ${idx + 1} of ${cards.length}`}
                aria-current={idx === currentIndex ? 'true' : undefined}
                className={cn(
                  'h-1.5 rounded-full bg-current transition-all duration-200',
                  idx === currentIndex ? 'w-5' : 'w-1.5 opacity-40 hover:opacity-70',
                )}
              />
            ))}
          </div>
          <p className="text-xs tabular-nums">
            {currentIndex + 1} of {totalSlides}
          </p>
        </div>
        <button
          type="button"
          onClick={goNext}
          disabled={currentIndex === totalSlides - 1}
          aria-label="Next card"
          className={cn(chipBase(tone), 'size-11 justify-center p-0 disabled:opacity-30')}
        >
          <ChevronRight className="size-5" />
        </button>
      </nav>

      <ThankBar groupId={data.group.id} tone={tone} note={thankYouNote} onThanked={onThanked} />

      <div className={cn('relative z-10 flex justify-center pb-2', chrome)}>
        <Branding />
      </div>
    </div>
  )
}

function chipBase(tone: 'pale' | 'dark') {
  return cn(
    'inline-flex h-10 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors',
    tone === 'dark'
      ? 'border-white/40 bg-white/15 text-white hover:bg-white/25'
      : 'border-[var(--gather-ink)]/15 bg-white/70 text-[var(--gather-ink)] hover:bg-white',
  )
}

function rgba([r, g, b]: readonly number[], a: number) {
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

function CardPanel({ card, tone }: { card: RevealCard; tone: 'pale' | 'dark' }) {
  useCoverFont(card.font ?? null)
  const panel = PANEL[tone]
  const from = card.isCoverCard ? 'From everyone' : card.contributorName ? `From ${card.contributorName}` : 'From a friend'

  return (
    <article
      className="w-full rounded-[22px] p-6 text-left shadow-[0_22px_50px_rgba(60,20,10,0.22)] md:p-8"
      style={{ backgroundColor: rgba(panel.bg, panel.alpha), color: rgba(panel.text, 1) }}
      data-testid="reveal-card"
    >
      <div className="flex items-center gap-2.5">
        {!card.isCoverCard && (
          <Avatar src={card.avatarUrl} name={card.contributorName || 'A friend'} size="md" className="bg-[var(--gather-seat-dim)] [&_span]:text-[var(--gather-ink)]" />
        )}
        <p
          className={cn(
            'text-xs font-bold uppercase tracking-wider',
            tone === 'pale' && 'text-[var(--gather-accent)]',
          )}
        >
          {from}
        </p>
      </div>

      <p
        className="mt-4 whitespace-pre-wrap break-words text-lg leading-relaxed md:text-xl"
        style={card.font ? { fontFamily: `'${card.font.familyName}', var(--font-sans, sans-serif)` } : undefined}
      >
        {card.messageBody}
      </p>

      {card.photoUrl && (
        <img src={card.photoUrl} alt={`Photo from ${card.contributorName || 'a friend'}`} className="mt-5 max-h-64 w-full rounded-xl object-cover" />
      )}

      {card.audioUrl && (
        <audio controls src={card.audioUrl} className="mt-4 h-10 w-full" aria-label={`Voice note from ${card.contributorName || 'a friend'}`} />
      )}

      {(card.gift || card.ownGiftNote) && (
        <div className="mt-4 flex flex-wrap gap-2">
          {card.gift && (
            <span className="inline-flex max-w-full items-center gap-2 rounded-full bg-current/10 px-3 py-1.5 text-xs font-medium">
              {card.gift.imageUrl && <img src={card.gift.imageUrl} alt="" className="size-6 rounded-md object-cover" />}
              <span className="truncate">🎁 {card.gift.name}</span>
            </span>
          )}
          {card.ownGiftNote && (
            <span className="inline-flex max-w-full items-center rounded-full bg-current/10 px-3 py-1.5 text-xs font-medium">
              <span className="truncate">🎁 {card.ownGiftNote}</span>
            </span>
          )}
        </div>
      )}
    </article>
  )
}

function ReactionChips({
  reactions,
  tone,
  onReact,
}: {
  reactions: RevealReaction[]
  tone: 'pale' | 'dark'
  onReact: (emoji: string) => void
}) {
  return (
    <div className="mt-5 flex flex-wrap justify-center gap-2">
      {REVEAL_REACTIONS.map(({ emoji, label }) => {
        const r = reactions.find((x) => x.emoji === emoji)
        const mine = !!r?.mine
        // Show a count only when someone besides this device reacted.
        const others = (r?.count ?? 0) - (mine ? 1 : 0)
        return (
          <button
            key={emoji}
            type="button"
            aria-pressed={mine}
            onClick={() => onReact(emoji)}
            className={cn(
              chipBase(tone),
              mine && (tone === 'dark' ? 'border-white bg-white text-[var(--gather-ink)] hover:bg-white' : 'border-[var(--gather-ink)] bg-[var(--gather-ink)] text-white hover:bg-[var(--gather-ink)]'),
            )}
          >
            <span aria-hidden="true">{emoji}</span>
            {label}
            {others > 0 && <span className="tabular-nums">{r!.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** "Thank everyone": one note from the recipient to everyone who signed (B7). */
function ThankBar({
  groupId,
  tone,
  note,
  onThanked,
}: {
  groupId: string
  tone: 'pale' | 'dark'
  note: string | null
  onThanked: (note: string) => void
}) {
  const [text, setText] = useState('')
  const [editing, setEditing] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const send = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    const body = text.trim()
    if (!body || sending) return
    setSending(true)
    setError(null)
    try {
      const res = await thankEveryone({ data: { groupId, note: body } })
      onThanked(res.thankYouNote)
      setEditing(false)
      setText('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send your thanks')
    } finally {
      setSending(false)
    }
  }

  const chrome = tone === 'dark' ? 'text-white' : 'text-[var(--gather-ink)]'

  if (note && !editing) {
    return (
      <div className={cn('relative z-10 mx-auto flex w-full max-w-lg items-center justify-center gap-2 px-4 pb-3 text-sm', chrome)} role="status">
        <Check className="size-4 shrink-0" />
        <span className="font-medium">Thanks sent to everyone</span>
        <button
          type="button"
          onClick={() => {
            setText(note)
            setEditing(true)
          }}
          className="ml-1 underline underline-offset-2"
        >
          Edit
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={send} className="relative z-10 mx-auto w-full max-w-lg px-4 pb-3">
      <div className="flex gap-2">
        <label htmlFor="thank-everyone" className="sr-only">
          Thank everyone
        </label>
        <input
          id="thank-everyone"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Thank everyone…"
          maxLength={1000}
          className="h-11 min-w-0 flex-1 rounded-full border border-[var(--gather-ink)]/10 bg-white px-4 text-sm text-[var(--gather-ink)] placeholder:text-[var(--gather-ink-soft)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--gather-accent)]"
        />
        <button
          type="submit"
          aria-label="Send thanks"
          disabled={!text.trim() || sending}
          className={cn(
            'flex size-11 shrink-0 items-center justify-center rounded-full transition-opacity hover:opacity-90 disabled:opacity-50',
            tone === 'dark' ? 'bg-white text-[var(--gather-ink)]' : 'bg-[var(--gather-ink)] text-white',
          )}
        >
          <Send className="size-4" />
        </button>
      </div>
      {error && (
        <p role="alert" className={cn('mt-1.5 text-center text-xs', chrome)}>
          {error}
        </p>
      )}
    </form>
  )
}

function EndCard({
  occasion,
  people,
  recipientName,
  collectiveGift,
}: {
  occasion: OccasionKey | null
  people: RevealCard[]
  recipientName: string | null
  collectiveGift: RevealData['collectiveGift']
}) {
  const [giftUnwrapped, setGiftUnwrapped] = useState(false)
  const seats: GatheringSeat[] = people.map((c, i) => ({
    id: String(i),
    name: c.contributorName || 'A friend',
    filled: true,
    photoUrl: c.avatarUrl,
    excerpt: c.summary ?? c.messageBody,
  }))

  return (
    <div className="flex w-full max-w-md flex-col items-center text-center">
      {seats.length > 0 && (
        <GatheringSurface occasion={occasion} seats={seats} size="sm" animate={false} className="w-full" />
      )}

      <h2 className="mt-6 text-balance font-heading text-2xl font-normal text-[var(--gather-ink)]">
        {recipientName ? `That's your table, ${recipientName}.` : "That's your table."}
      </h2>

      {collectiveGift && (
        <button
          type="button"
          onClick={() => setGiftUnwrapped(true)}
          disabled={giftUnwrapped}
          className="mt-5 flex w-full flex-col items-center gap-2 rounded-2xl border border-[var(--gather-accent)]/25 bg-[var(--gather-card)] px-5 py-4 shadow-sm transition-all disabled:cursor-default enabled:hover:-translate-y-0.5 enabled:hover:shadow-md"
          data-testid="reveal-gift"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--gather-ink-soft)]">
            {giftUnwrapped ? 'From all of you' : 'A gift from everyone'}
          </p>
          {giftUnwrapped ? (
            <>
              {collectiveGift.imageUrl && (
                <img src={collectiveGift.imageUrl} alt="" className="size-16 rounded-lg object-cover gather-animate-card" />
              )}
              <p className="text-sm font-medium text-[var(--gather-ink)]">{collectiveGift.name}</p>
              {collectiveGift.note && <p className="text-xs text-[var(--gather-ink-soft)]">{collectiveGift.note}</p>}
            </>
          ) : (
            <>
              <span className="text-3xl" aria-hidden="true">🎁</span>
              <span className="text-sm font-medium text-[var(--gather-accent)]">Tap to unwrap</span>
            </>
          )}
        </button>
      )}
    </div>
  )
}
