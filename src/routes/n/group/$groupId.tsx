import { createFileRoute, Link } from '@tanstack/react-router'
import { useState, useEffect, useRef, useCallback } from 'react'
import { Heart } from 'lucide-react'
import { getPublishedGroupNod } from '@/lib/group-publish.functions'
import { getBulkReactions, toggleReaction, addNodResponse } from '@/lib/reactions.functions'
import type { ReactionSummary, NodResponse } from '@/lib/reactions.functions'
import { GatheringSurface, type GatheringSeat } from '@/components/nods/gathering-surface'
import type { OccasionKey } from '@/lib/occasions'
import { Skeleton } from '@/components/ui/skeleton'
import { FALLBACK_BG_COLOR } from '@/lib/constants'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/n/group/$groupId')({
  loader: ({ params }) => getPublishedGroupNod({ data: params.groupId }),
  pendingComponent: () => (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#fef0ec] to-[#faf7f4] px-4 py-12">
      <div className="flex w-full max-w-md flex-col items-center rounded-3xl px-8 pb-12 pt-12" style={{ backgroundColor: '#fde8da' }}>
        <Skeleton className="size-16 rounded-full bg-white/40" />
        <Skeleton className="mt-6 h-4 w-52 rounded-lg bg-white/40" />
        <Skeleton className="mt-3 h-8 w-44 rounded-lg bg-white/40" />
        <Skeleton className="mt-4 h-3 w-36 rounded-lg bg-white/40" />
        <Skeleton className="mt-8 h-12 w-full rounded-full bg-white/40" />
      </div>
    </div>
  ),
  head: ({ loaderData }) => {
    const title = loaderData?.group?.title
      ? `${loaderData.group.title} — Thirdnod`
      : 'Group Nod — Thirdnod'
    const description = loaderData?.recipientName
      ? `A group nod for ${loaderData.recipientName}`
      : 'A group nod shared via Thirdnod'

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
  component: GroupNodViewPage,
})

/**
 * Tracks the user's reduced-motion preference so each reveal beat (envelope
 * open, room assemble, carousel slide) can swap its travel animation for an
 * instant/cross-fade path. SSR-safe: starts false, resolves in an effect.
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

// --- Envelope Reveal Phase ---

function EnvelopeReveal({
  occasion,
  recipientName,
  title,
  cardCount,
  onOpen,
}: {
  occasion: OccasionKey | null
  recipientName: string | null
  title: string | null
  cardCount: number
  onOpen: () => void
}) {
  const [opening, setOpening] = useState(false)
  const [particles, setParticles] = useState<Array<{ id: number; x: number; y: number; angle: number; speed: number; color: string }>>([])
  const reducedMotion = usePrefersReducedMotion()

  const handleOpen = () => {
    setOpening(true)
    // Reduced motion: skip the burst + open choreography, go straight in.
    if (reducedMotion) {
      onOpen()
      return
    }
    // Generate particle burst
    const colors = ['#c2553a', '#e8a090', '#fde8da', '#9b918a', '#6b5f54']
    const newParticles = Array.from({ length: 20 }, (_, i) => ({
      id: i,
      x: 50,
      y: 45,
      angle: (360 / 20) * i + Math.random() * 18,
      speed: 2 + Math.random() * 3,
      color: colors[i % colors.length]!,
    }))
    setParticles(newParticles)

    setTimeout(() => {
      onOpen()
    }, 1200)
  }

  return (
    <div
      className="gathering-surface fixed inset-0 flex items-center justify-center"
      data-occasion={occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      {/* Ambient sparkles */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {[
          { top: '15%', left: '12%', size: 5, delay: 0 },
          { top: '25%', right: '15%', size: 4, delay: 1.5 },
          { bottom: '30%', left: '18%', size: 6, delay: 3 },
          { bottom: '20%', right: '12%', size: 5, delay: 4.5 },
        ].map((s, i) => (
          <span
            key={i}
            className="absolute block rounded-full bg-brand/20 animate-sparkle-float"
            style={{
              top: s.top,
              bottom: s.bottom,
              left: s.left,
              right: s.right,
              width: s.size,
              height: s.size,
              animationDelay: `${s.delay}s`,
            }}
          />
        ))}
      </div>

      {/* Particle burst */}
      {particles.map((p) => (
        <span
          key={p.id}
          className="absolute size-2 rounded-full animate-particle-burst"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            backgroundColor: p.color,
            '--angle': `${p.angle}deg`,
            '--speed': `${p.speed}`,
          } as React.CSSProperties}
        />
      ))}

      <div className={cn(
        'flex w-full max-w-md flex-col items-center px-8 transition-all duration-700',
        opening && 'scale-95 opacity-0',
      )}>
        {/* Envelope */}
        <div className="relative mb-8">
          <div className={cn(
            'relative h-24 w-36 rounded-md shadow-lg transition-transform duration-700 origin-bottom',
            opening && 'scale-110',
          )} style={{ backgroundColor: '#e8a090' }}>
            {/* Envelope body */}
            <div className="absolute inset-0 rounded-md" style={{ backgroundColor: '#fde8da' }}>
              <div className="absolute inset-x-0 bottom-0 h-12 rounded-b-md" style={{ backgroundColor: '#e8a090', opacity: 0.3 }} />
            </div>
            {/* Envelope flap */}
            <div
              className={cn(
                'absolute inset-x-0 top-0 h-12 origin-top transition-transform duration-700',
                opening && '-scale-y-100',
              )}
              style={{
                background: 'linear-gradient(180deg, var(--gather-accent) 0%, #e8a090 100%)',
                clipPath: 'polygon(0 0, 50% 100%, 100% 0)',
                borderRadius: '6px 6px 0 0',
              }}
            />
            {/* Heart seal */}
            <div className={cn(
              'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex size-8 items-center justify-center rounded-full bg-white shadow-sm transition-all duration-500',
              opening && 'scale-0 opacity-0',
            )}>
              <Heart className="size-4 fill-[var(--gather-accent)] text-[var(--gather-accent)]" />
            </div>
          </div>
        </div>

        {/* Text */}
        <p className="text-center text-[11px] font-semibold uppercase tracking-widest text-[var(--gather-accent)]">
          {cardCount <= 1 ? 'Someone has something for you' : 'People have something for you'}
        </p>

        {recipientName && (
          <h1 className="mt-3 text-center font-heading text-2xl font-normal tracking-tight text-foreground">
            {recipientName}
          </h1>
        )}

        {title && (
          <p className="mt-2 text-center text-sm text-foreground/70">
            {title}
          </p>
        )}

        <p className="mt-4 text-center text-xs text-foreground/50">
          {cardCount} {cardCount === 1 ? 'message' : 'messages'} waiting for you
        </p>

        <button
          type="button"
          onClick={handleOpen}
          disabled={opening}
          className="mt-8 flex h-12 w-full max-w-[240px] items-center justify-center rounded-full bg-foreground text-sm font-semibold text-background transition-all hover:opacity-90 active:scale-[0.98] disabled:pointer-events-none"
        >
          Open your messages
        </button>

        <div className="mt-8 flex items-center gap-1.5 text-xs text-foreground/40">
          Sent with <Heart className="size-3 fill-current text-red-400" /> via{' '}
          <Link to="/" className="font-semibold text-foreground/60 hover:underline">
            Thirdnod
          </Link>
        </div>
      </div>
    </div>
  )
}

// --- Assemble Beat (the room fills before the carousel) ---

function AssembleBeat({
  occasion,
  recipientName,
  seats,
  onContinue,
}: {
  occasion: OccasionKey | null
  recipientName: string | null
  seats: GatheringSeat[]
  onContinue: () => void
}) {
  const peopleCount = seats.length
  const reducedMotion = usePrefersReducedMotion()

  // Auto-advance into the cards once the room has assembled. Skipped under
  // reduced motion so those users set their own pace via the button below
  // (which is always present); nobody is forced to wait either way.
  useEffect(() => {
    if (reducedMotion) return
    const t = setTimeout(onContinue, 3200)
    return () => clearTimeout(t)
  }, [onContinue, reducedMotion])

  const headline =
    peopleCount <= 1
      ? 'Someone came together for you.'
      : `${peopleCount} people came together for you.`

  return (
    <div
      className="gathering-surface fixed inset-0 flex flex-col items-center justify-center overflow-y-auto px-5 py-10"
      data-occasion={occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      <div className="flex w-full max-w-md flex-col items-center">
        <p className="text-center text-[11px] font-semibold uppercase tracking-widest text-[var(--gather-accent)]">
          Everyone who showed up
        </p>
        <h1 className="mt-3 text-balance text-center font-heading text-2xl font-normal leading-snug text-[var(--gather-ink)]">
          {headline}
        </h1>

        {peopleCount > 0 && (
          <GatheringSurface
            occasion={occasion}
            seats={seats}
            size="md"
            className="mt-7 w-full"
          />
        )}

        <button
          type="button"
          onClick={onContinue}
          className="mt-8 flex h-12 w-full max-w-[240px] items-center justify-center rounded-full bg-[var(--gather-ink)] text-sm font-semibold text-[var(--gather-surface)] transition-all hover:opacity-90 active:scale-[0.98]"
        >
          {recipientName ? `Read what they wrote` : 'Read their messages'}
        </button>
      </div>
    </div>
  )
}

// --- Full-Screen Carousel ---

const EMOJI_OPTIONS = ['❤️', '😊', '🎉', '👏', '🙏', '😍'] as const

function GroupNodViewPage() {
  const data = Route.useLoaderData()
  // Reveal spine: envelope → assemble beat (the room fills) → cards → end card.
  const [phase, setPhase] = useState<'envelope' | 'assemble' | 'cards'>('envelope')
  const opened = phase === 'cards'
  const reducedMotion = usePrefersReducedMotion()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [transitioning, setTransitioning] = useState(false)
  const [slideDirection, setSlideDirection] = useState<'left' | 'right' | null>(null)

  const [reactions, setReactions] = useState<Record<string, ReactionSummary[]>>({})
  const [_responses, setResponses] = useState<Record<string, NodResponse[]>>({})
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [reactionsLoaded, setReactionsLoaded] = useState(false)

  // End card state
  const [thankYouText, setThankYouText] = useState('')
  const [sendingThankYou, setSendingThankYou] = useState(false)
  const [thankYouSent, setThankYouSent] = useState(false)

  const touchStartX = useRef(0)
  const touchDeltaX = useRef(0)

  // Total slides = cards + 1 end card
  const cards = data?.cards ?? []
  const totalSlides = cards.length + 1
  const isEndCard = currentIndex === cards.length

  const occasion = data?.occasion ?? null
  // Seats for the assemble beat + end card "full room": the real people who
  // showed up (the "From everyone" cover card is not a person).
  const seats: GatheringSeat[] = cards
    .filter((c) => !c.isCoverCard)
    .map((c, i) => ({
      id: String(i),
      name: c.contributorName || 'A friend',
      filled: true,
      photoUrl: c.photoUrl,
      excerpt: c.summary ?? c.messageBody,
    }))

  const goTo = useCallback(
    (newIndex: number) => {
      if (!data || transitioning) return
      if (newIndex < 0 || newIndex >= totalSlides || newIndex === currentIndex) return
      setSlideDirection(newIndex > currentIndex ? 'left' : 'right')
      setTransitioning(true)
      setTimeout(() => {
        setCurrentIndex(newIndex)
        setSlideDirection(null)
        setTransitioning(false)
      }, 300)
    },
    [currentIndex, data, transitioning, totalSlides],
  )

  const goPrev = useCallback(() => goTo(currentIndex - 1), [goTo, currentIndex])
  const goNext = useCallback(() => goTo(currentIndex + 1), [goTo, currentIndex])

  // Load reactions when opened
  useEffect(() => {
    if (!opened || !data || reactionsLoaded) return
    const nodIds = data.cards.map((c) => c.nodId)
    if (nodIds.length === 0) return
    getBulkReactions({ data: nodIds }).then((result) => {
      setReactions(result.reactions)
      setIsAuthenticated(result.isAuthenticated)
      setReactionsLoaded(true)
    }).catch(() => {
      setReactionsLoaded(true)
    })
  }, [opened, data, reactionsLoaded])

  const handleReaction = useCallback(async (nodId: string, emoji: string) => {
    if (!isAuthenticated) return

    setReactions((prev) => {
      const existing = prev[nodId] ?? []
      const idx = existing.findIndex((r) => r.emoji === emoji)
      if (idx >= 0) {
        const r = existing[idx]!
        if (r.userReacted) {
          const updated = r.count <= 1
            ? existing.filter((_, i) => i !== idx)
            : existing.map((r2, i) => i === idx ? { ...r2, count: r2.count - 1, userReacted: false } : r2)
          return { ...prev, [nodId]: updated }
        }
        return {
          ...prev,
          [nodId]: existing.map((r2, i) =>
            i === idx ? { ...r2, count: r2.count + 1, userReacted: true } : r2,
          ),
        }
      }
      return {
        ...prev,
        [nodId]: [...existing, { emoji, count: 1, userReacted: true }],
      }
    })

    try {
      await toggleReaction({ data: { nodId, emoji } })
    } catch {
      setReactionsLoaded(false)
    }
  }, [isAuthenticated])

  // Keyboard navigation
  useEffect(() => {
    if (!opened) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') goPrev()
      else if (e.key === 'ArrowRight') goNext()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [opened, goPrev, goNext])

  // Touch handlers
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]!.clientX
    touchDeltaX.current = 0
  }
  const handleTouchMove = (e: React.TouchEvent) => {
    touchDeltaX.current = e.touches[0]!.clientX - touchStartX.current
  }
  const handleTouchEnd = () => {
    if (touchDeltaX.current > 50) goPrev()
    else if (touchDeltaX.current < -50) goNext()
    touchDeltaX.current = 0
  }

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
        <h1 className="font-heading text-2xl font-normal text-foreground">
          Group nod not found
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This group nod may have been deleted or doesn't exist.
        </p>
        <Link
          to="/"
          className="mt-6 rounded-full bg-foreground px-6 py-2 text-sm font-medium text-background hover:opacity-90"
        >
          Go home
        </Link>
      </div>
    )
  }

  if (phase === 'envelope') {
    return (
      <EnvelopeReveal
        occasion={occasion}
        recipientName={data.recipientName}
        title={data.group.title}
        cardCount={cards.length}
        onOpen={() => setPhase('assemble')}
      />
    )
  }

  if (phase === 'assemble') {
    return (
      <AssembleBeat
        occasion={occasion}
        recipientName={data.recipientName}
        seats={seats}
        onContinue={() => setPhase('cards')}
      />
    )
  }

  const currentCard = !isEndCard ? cards[currentIndex] : null

  // Background for current card
  const getCardBg = (): React.CSSProperties => {
    if (isEndCard) return { backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }
    if (!currentCard) return { backgroundColor: FALLBACK_BG_COLOR }
    if (currentCard.swatch?.previewUrl) {
      return { backgroundImage: `url(${currentCard.swatch.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    }
    if (currentCard.background?.fileUrl) {
      return { backgroundImage: `url(${currentCard.background.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    }
    if (currentCard.background?.colorHex) {
      return { backgroundColor: currentCard.background.colorHex }
    }
    return { backgroundColor: FALLBACK_BG_COLOR }
  }

  return (
    <div
      className="gathering-surface fixed inset-0 flex flex-col"
      data-occasion={occasion ?? undefined}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Full-viewport background with parallax offset */}
      <div
        className="absolute inset-0 transition-all duration-300 ease-out"
        style={{
          ...getCardBg(),
          transform: reducedMotion || !slideDirection
            ? 'translateX(0)'
            : slideDirection === 'left'
              ? 'translateX(-15%)'
              : 'translateX(15%)',
        }}
      />

      {/* Overlay for readability */}
      <div className="absolute inset-0 bg-black/5" />

      {/* Content */}
      <div className={cn(
        'relative z-10 flex flex-1 flex-col overflow-hidden transition-all duration-300 ease-out',
        slideDirection === 'left' && cn('opacity-0', !reducedMotion && 'translate-x-[-100%]'),
        slideDirection === 'right' && cn('opacity-0', !reducedMotion && 'translate-x-[100%]'),
        !slideDirection && 'translate-x-0 opacity-100',
      )}>
        {/* Card content area — scrolls when a message is long (up to 3000 chars) */}
        <div className="flex flex-1 flex-col items-center overflow-y-auto px-6 py-12">
          {isEndCard ? (
            // End Card
            <EndCard
              occasion={occasion}
              seats={seats}
              recipientName={data.recipientName}
              cardCount={cards.length}
              collectiveGift={data.collectiveGift}
              isAuthenticated={isAuthenticated}
              thankYouText={thankYouText}
              setThankYouText={setThankYouText}
              sendingThankYou={sendingThankYou}
              thankYouSent={thankYouSent}
              onSendThankYou={async () => {
                if (!thankYouText.trim() || sendingThankYou) return
                setSendingThankYou(true)
                try {
                  // Use the first card's nodId for group-level response
                  const firstNodId = cards[0]?.nodId
                  if (firstNodId) {
                    await addNodResponse({ data: { nodId: firstNodId, responseBody: thankYouText.trim() } })
                  }
                  setThankYouSent(true)
                  setThankYouText('')
                } catch { /* fail silently */ }
                setSendingThankYou(false)
              }}
              onReaction={(emoji) => {
                const firstNodId = cards[0]?.nodId
                if (firstNodId) handleReaction(firstNodId, emoji)
              }}
              groupReactions={reactions[cards[0]?.nodId ?? ''] ?? []}
            />
          ) : currentCard ? (
            // Card content
            <CardContent
              card={currentCard}
              reactions={reactions[currentCard.nodId] ?? []}
              isAuthenticated={isAuthenticated}
              onReaction={handleReaction}
              onReply={async (nodId, body) => {
                const result = await addNodResponse({ data: { nodId, responseBody: body } })
                setResponses((prev) => ({
                  ...prev,
                  [nodId]: [...(prev[nodId] ?? []), { id: result.responseId, userId: null, userName: null, responseBody: body, createdAt: new Date() }],
                }))
              }}
            />
          ) : null}
        </div>

        {/* Bottom navigation */}
        <div className="relative z-10 flex flex-col items-center gap-3 pb-8">
          {/* Dot indicators */}
          <div className="flex items-center gap-1.5">
            {Array.from({ length: totalSlides }, (_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => goTo(idx)}
                aria-label={idx === cards.length ? 'Go to closing card' : `Go to card ${idx + 1} of ${totalSlides}`}
                aria-current={idx === currentIndex ? 'true' : undefined}
                className={cn(
                  'rounded-full transition-all duration-200',
                  idx === currentIndex
                    ? 'h-2 w-5 bg-white shadow-sm'
                    : 'size-2 bg-white/40 hover:bg-white/60',
                )}
              />
            ))}
          </div>
          <p className="text-xs tabular-nums text-white/70 drop-shadow-sm">
            {currentIndex + 1} of {totalSlides}
          </p>
        </div>
      </div>

      {/* Edge tap zones */}
      <button
        type="button"
        onClick={goPrev}
        disabled={currentIndex === 0 || transitioning}
        className="absolute left-0 top-0 z-20 h-full w-1/5 cursor-w-resize opacity-0 disabled:cursor-default"
        aria-label="Previous"
      />
      <button
        type="button"
        onClick={goNext}
        disabled={currentIndex === totalSlides - 1 || transitioning}
        className="absolute right-0 top-0 z-20 h-full w-1/5 cursor-e-resize opacity-0 disabled:cursor-default"
        aria-label="Next"
      />

      {/* Thirdnod branding */}
      <div className="absolute bottom-2 left-0 right-0 z-30 flex justify-center">
        <p className="flex items-center gap-1.5 text-[10px] text-white/40 drop-shadow-sm">
          Sent with <Heart className="size-2.5 fill-current text-red-300" /> via{' '}
          <Link to="/" className="font-semibold text-white/60 hover:underline">
            Thirdnod
          </Link>
        </p>
      </div>

      {/* CSS animations */}
      <style>{`
        @keyframes sparkle-float {
          0%, 100% { opacity: 0; transform: translateY(0) scale(0.5); }
          20% { opacity: 1; transform: translateY(-10px) scale(1); }
          80% { opacity: 0.5; transform: translateY(10px) scale(0.7); }
        }
        .animate-sparkle-float {
          animation: sparkle-float 8s ease-in-out infinite;
        }
        @keyframes particle-burst {
          0% { opacity: 1; transform: translate(0, 0) scale(1); }
          100% { opacity: 0; transform: translate(
            calc(cos(var(--angle)) * var(--speed) * 60px),
            calc(sin(var(--angle)) * var(--speed) * 60px)
          ) scale(0); }
        }
        .animate-particle-burst {
          animation: particle-burst 0.8s ease-out forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-sparkle-float { animation: none; opacity: 0; }
          .animate-particle-burst { animation: none; opacity: 0; }
        }
      `}</style>
    </div>
  )
}

// --- Card Content (Full-viewport version) ---

function CardContent({
  card,
  reactions,
  isAuthenticated,
  onReaction,
  onReply: _onReply,
}: {
  card: NonNullable<ReturnType<typeof Route.useLoaderData>>['cards'][number]
  reactions: ReactionSummary[]
  isAuthenticated: boolean
  onReaction: (nodId: string, emoji: string) => void
  onReply: (nodId: string, body: string) => Promise<void>
}) {
  const [showPicker, setShowPicker] = useState(false)

  return (
    <div className="my-auto flex w-full max-w-lg flex-col items-center text-center">
      {/* From label */}
      <p className="text-[11px] font-semibold uppercase tracking-widest text-white/70 drop-shadow-sm">
        {card.isCoverCard ? 'From everyone' : card.contributorName ? `From ${card.contributorName}` : 'Anonymous'}
      </p>

      {/* Message */}
      <p
        className="mt-4 max-w-md whitespace-pre-wrap break-words text-lg leading-relaxed text-white drop-shadow-sm"
        style={card.font ? { fontFamily: card.font.familyName } : undefined}
      >
        {card.messageBody}
      </p>

      {/* Photo */}
      {card.photoUrl && (
        <img
          src={card.photoUrl}
          alt=""
          className="mt-6 max-h-48 rounded-xl object-cover shadow-lg"
        />
      )}

      {/* Audio */}
      {card.audioUrl && (
        <div className="mt-4">
          <audio controls src={card.audioUrl} className="h-8 w-56 opacity-90" />
        </div>
      )}

      {/* Gift badge */}
      {card.gift && (
        <div className="mt-4 flex items-center gap-2 rounded-full border border-white/30 bg-white/20 px-3 py-1.5 backdrop-blur-sm">
          {card.gift.imageUrl && (
            <img src={card.gift.imageUrl} alt="" className="size-6 rounded-md object-cover" />
          )}
          <span className="text-xs font-medium text-white drop-shadow-sm">
            🎁 {card.gift.name}
          </span>
        </div>
      )}

      {/* Per-card reactions */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
        {reactions.map((r) => (
          <button
            key={r.emoji}
            type="button"
            onClick={() => onReaction(card.nodId, r.emoji)}
            disabled={!isAuthenticated}
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-all backdrop-blur-sm',
              r.userReacted
                ? 'border-white/40 bg-white/30'
                : 'border-white/20 bg-white/10 hover:bg-white/20',
              !isAuthenticated && 'cursor-default',
            )}
          >
            <span>{r.emoji}</span>
            <span className="tabular-nums text-white/80">{r.count}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowPicker(!showPicker)}
          disabled={!isAuthenticated}
          className={cn(
            'flex size-8 items-center justify-center rounded-full border border-white/20 bg-white/10 text-sm text-white/60 transition-all hover:bg-white/20',
            !isAuthenticated && 'cursor-default opacity-50',
          )}
          title={isAuthenticated ? 'Add reaction' : 'Sign in to react'}
        >
          +
        </button>
      </div>
      {showPicker && (
        <div className="mt-2 flex items-center gap-1 rounded-full border border-white/20 bg-white/20 px-3 py-1.5 shadow-lg backdrop-blur-sm">
          {EMOJI_OPTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onReaction(card.nodId, emoji)
                setShowPicker(false)
              }}
              className="rounded-full p-1.5 text-lg transition-transform hover:scale-125"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

// --- End Card ---

function EndCard({
  occasion,
  seats,
  recipientName,
  cardCount,
  collectiveGift,
  isAuthenticated,
  thankYouText,
  setThankYouText,
  sendingThankYou,
  thankYouSent,
  onSendThankYou,
  onReaction,
  groupReactions,
}: {
  occasion: OccasionKey | null
  seats: GatheringSeat[]
  recipientName: string | null
  cardCount: number
  collectiveGift: { name: string; imageUrl: string | null; target: number | null } | null
  isAuthenticated: boolean
  thankYouText: string
  setThankYouText: (v: string) => void
  sendingThankYou: boolean
  thankYouSent: boolean
  onSendThankYou: () => void
  onReaction: (emoji: string) => void
  groupReactions: ReactionSummary[]
}) {
  const [giftUnwrapped, setGiftUnwrapped] = useState(false)

  return (
    <div className="my-auto flex w-full max-w-md flex-col items-center text-center">
      {/* The full lit room — everyone who showed up, as the closing frame */}
      {seats.length > 0 && (
        <GatheringSurface
          occasion={occasion}
          seats={seats}
          size="sm"
          animate={false}
          className="w-full"
        />
      )}

      <h2 className="mt-6 text-balance font-heading text-2xl font-normal text-[var(--gather-ink)]">
        {recipientName ? `That's your table, ${recipientName}.` : "That's your table."}
      </h2>

      <p className="mt-2 text-sm text-[var(--gather-ink-soft)]">
        {cardCount} {cardCount === 1 ? 'person' : 'people'} came together for you
      </p>

      {collectiveGift && (
        <button
          type="button"
          onClick={() => setGiftUnwrapped(true)}
          disabled={giftUnwrapped}
          className="mt-5 flex w-full flex-col items-center gap-2 rounded-2xl border border-[var(--gather-accent)]/25 bg-[var(--gather-card)]/70 px-5 py-4 shadow-sm backdrop-blur-sm transition-all disabled:cursor-default enabled:hover:-translate-y-0.5 enabled:hover:shadow-md enabled:active:scale-[0.99]"
        >
          <p className="text-xs font-medium uppercase tracking-wide text-[var(--gather-ink-soft)]">
            {giftUnwrapped ? 'Group gift' : 'A group gift for you'}
          </p>
          {giftUnwrapped ? (
            <>
              {collectiveGift.imageUrl && (
                <img src={collectiveGift.imageUrl} alt="" className="size-16 rounded-lg object-cover gather-animate-card" />
              )}
              <p className="text-sm font-medium text-[var(--gather-ink)]">{collectiveGift.name}</p>
            </>
          ) : (
            <>
              <span className="text-3xl" aria-hidden="true">🎁</span>
              <span className="text-sm font-medium text-[var(--gather-accent)]">Tap to unwrap</span>
            </>
          )}
        </button>
      )}

      {/* Group-level emoji reactions */}
      <div className="mt-6 flex items-center gap-2">
        {(['❤️', '😊', '🎉', '😢'] as const).map((emoji) => {
          const existing = groupReactions.find((r) => r.emoji === emoji)
          return (
            <button
              key={emoji}
              type="button"
              onClick={() => onReaction(emoji)}
              disabled={!isAuthenticated}
              className={cn(
                'flex size-12 items-center justify-center rounded-full text-xl transition-all',
                existing?.userReacted
                  ? 'bg-brand/20 ring-2 ring-brand/40 scale-110'
                  : 'bg-foreground/5 hover:bg-foreground/10 hover:scale-105',
                !isAuthenticated && 'cursor-default',
              )}
            >
              {emoji}
            </button>
          )
        })}
      </div>

      {/* Thank-you note */}
      {isAuthenticated && !thankYouSent && (
        <div className="mt-6 w-full">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={thankYouText}
              onChange={(e) => setThankYouText(e.target.value)}
              placeholder="Write a thank you note..."
              aria-label="Thank you note"
              maxLength={500}
              className="h-10 flex-1 rounded-full border border-foreground/10 bg-white/80 px-4 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none focus:ring-2 focus:ring-brand/20"
            />
            <button
              type="button"
              onClick={onSendThankYou}
              disabled={!thankYouText.trim() || sendingThankYou}
              className="h-10 rounded-full bg-foreground px-5 text-sm font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              Send
            </button>
          </div>
        </div>
      )}

      {thankYouSent && (
        <div className="mt-6 flex items-center gap-2 rounded-full bg-green-50 px-4 py-2 text-sm text-green-700">
          <span>✓</span> Thank you sent!
        </div>
      )}

      {!isAuthenticated && (
        <p className="mt-6 text-xs text-foreground/40">
          Sign in to react and leave a thank you note
        </p>
      )}
    </div>
  )
}
