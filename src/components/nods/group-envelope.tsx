import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Heart, Pause, Play } from 'lucide-react'
import type { ResolvedDefaults } from '@/lib/assets.functions'
import { getRevealInteractions, toggleRevealReaction } from '@/lib/group-reveal.functions'
import { BIG_GROUP, RAIL_SIZE, groundColor, namesLine, railStart, readNodsKey } from '@/lib/group-envelope'
import { REVEAL_REACTIONS, type RevealEmoji } from '@/lib/group-reveal'
import { hasCover } from '@/lib/group-cover'
import { getGuestKey } from '@/lib/guest-key'
import { getOccasion } from '@/lib/occasions'
import { FALLBACK_BG_COLOR } from '@/lib/constants'
import { color } from '@/lib/design/tokens'
import { fontStack, useLoadFonts } from '@/lib/hooks/use-load-fonts'
import { GiftMark } from '@/components/pinboard/board'
import { fontStyle, paperInk, paperStyle, resolvePaper } from '@/components/pinboard/design'
import { CoverBackground, TITLE_ROOM, cardLabel, longestWordFit, useCoverFont } from './group-cover'
import { EndScreen, GiftScreen } from './group-envelope-end'
import { NodTiles, darkButton, lightButton, lineButton, type EnvelopeCard, type EnvelopeData, type EnvelopeNod } from './group-envelope-parts'
import { cn } from '@/lib/utils'

const textLink = 'inline-flex min-h-12 items-center text-body-lg font-semibold underline underline-offset-4'

/** The screen behind a nod: its sender's background, darkened under text when it is a picture. */
function groundStyle(bg: EnvelopeCard['background'], defaults: ResolvedDefaults): React.CSSProperties {
  const chosen = bg?.colorHex || bg?.fileUrl ? bg : defaults.background
  if (!chosen?.colorHex && chosen?.fileUrl) {
    return {
      backgroundColor: color.foreground,
      backgroundImage: `linear-gradient(rgba(0,0,0,0.6), rgba(0,0,0,0.6)), url("${chosen.fileUrl}")`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      color: '#ffffff',
    }
  }
  const ground = groundColor(chosen?.colorHex ?? FALLBACK_BG_COLOR)
  return { backgroundColor: ground.color, color: ground.text }
}

/** The nods this device has read, remembered between visits. */
function useReadNods(groupId: string, nodIds: string[], preview: boolean) {
  const [read, setRead] = useState<ReadonlySet<string>>(new Set())
  const [returning, setReturning] = useState(false)

  useEffect(() => {
    if (preview) return
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(readNodsKey(groupId)) ?? '[]')
      const known = Array.isArray(saved) ? nodIds.filter((id) => saved.includes(id)) : []
      if (known.length > 0) {
        setRead(new Set(known))
        setReturning(true)
      }
    } catch {
      // Storage is blocked or unreadable: start from the sealed envelope.
    }
    // Once per card: `nodIds` is a new array on every render.
  }, [groupId, preview])

  const markRead = (id: string) => {
    if (read.has(id)) return
    const next = new Set(read).add(id)
    setRead(next)
    if (preview) return
    try {
      localStorage.setItem(readNodsKey(groupId), JSON.stringify([...next]))
    } catch {
      // Progress lasts until the page is closed.
    }
  }

  return { read, returning, markRead }
}

/** "Love it" and "Made me cry" on each nod, and the thank-you if one was sent. */
function useReveal(groupId: string, preview: boolean) {
  const [mine, setMine] = useState<ReadonlySet<string>>(new Set())
  const [thankYouNote, setThankYouNote] = useState<string | null>(null)
  // Reactions tapped before the saved ones arrived: the tap wins.
  const tapped = useRef(new Set<string>())

  useEffect(() => {
    if (preview) return
    let cancelled = false
    getRevealInteractions({ data: { groupId, guestKey: getGuestKey() } })
      .then((data) => {
        if (cancelled) return
        const saved = Object.entries(data.reactions).flatMap(([id, list]) => list.filter((r) => r.mine).map((r) => `${id}:${r.emoji}`))
        setMine((prev) => new Set([...prev, ...saved.filter((key) => !tapped.current.has(key))]))
        setThankYouNote(data.thankYouNote)
      })
      .catch(() => {
        // The nods can still be read without these.
      })
    return () => {
      cancelled = true
    }
  }, [groupId, preview])

  const toggle = async (nodId: string, emoji: RevealEmoji) => {
    const key = `${nodId}:${emoji}`
    const set = (on: boolean) =>
      setMine((prev) => {
        const next = new Set(prev)
        if (on) next.add(key)
        else next.delete(key)
        return next
      })
    const was = mine.has(key)
    tapped.current.add(key)
    set(!was)
    if (preview) return
    try {
      const { reactions } = await toggleRevealReaction({ data: { groupId, nodId, emoji, guestKey: getGuestKey() } })
      set(reactions.some((r) => r.emoji === emoji && r.mine))
    } catch {
      set(was)
    }
  }

  return { mine, toggle, thankYouNote, setThankYouNote }
}

type Screen = 'sealed' | 'opened' | 'gift' | 'end' | number

/**
 * A sent group nod as an envelope: open it, read one nod per screen, then the gift, then say
 * something back. The recipient's own link (`recipientKey`) shows the gifts and the thank-you;
 * anyone else reads the nods and ends at the comments. `preview` is the organizer looking at a
 * draft: the recipient's side, with nothing saved or sent.
 */
export function GroupEnvelope({
  data,
  defaults,
  recipientKey,
  preview = false,
}: {
  data: EnvelopeData
  defaults: ResolvedDefaults
  recipientKey: string | undefined
  preview?: boolean
}) {
  const [chosen, setChosen] = useState<Screen | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [address, setAddress] = useState({ saved: data.addressSaved, changeAllowed: data.addressChangeAllowed })
  const { read, returning, markRead } = useReadNods(data.id, data.cards.map((c) => c.nodId), preview)
  const reveal = useReveal(data.id, preview)
  const rootRef = useRef<HTMLDivElement>(null)

  // Someone coming back finds the envelope already open.
  const screen = chosen ?? (returning ? 'opened' : 'sealed')
  const total = data.cards.length
  const hasGiftScreen = data.gifts.length > 0

  const show = (next: Screen) => {
    setChosen(next)
    setShowAll(false)
    if (typeof next === 'number') markRead(data.cards[next]!.nodId)
  }

  useLoadFonts(data.cards.flatMap((c) => c.font ?? defaults.font ?? []))

  const nods: EnvelopeNod[] = data.cards.map((card, i) => {
    const paper = resolvePaper(card.swatch, defaults)
    return {
      ...card,
      font: card.font ?? defaults.font,
      name: card.isCoverCard ? 'Everyone' : card.contributorName || 'A friend',
      ground: groundStyle(card.background, defaults),
      paper,
      ink: paperInk(paper).ink,
      read: read.has(card.nodId),
      open: () => show(i),
    }
  })

  // A new screen starts at its top; focus moves to its heading when the pressed button is gone.
  const view = showAll ? 'all' : screen
  const firstView = useRef(view)
  useEffect(() => {
    if (firstView.current === view) return
    firstView.current = view
    rootRef.current?.scrollIntoView({ block: 'start' })
    if (document.activeElement === document.body) {
      rootRef.current?.querySelector<HTMLElement>('[data-screen-heading]')?.focus({ preventScroll: true })
    }
  }, [view])

  const accent = data.cover?.accent
  const envelopeGround: React.CSSProperties = accent
    ? { backgroundColor: groundColor(accent, true).color, color: '#ffffff' }
    : { backgroundColor: 'color-mix(in srgb, var(--gather-accent) 88%, black)', color: '#ffffff' }
  const ground: React.CSSProperties =
    view === 'all' || view === 'end'
      ? { backgroundColor: color.foreground, color: '#ffffff' }
      : view === 'gift'
        ? { backgroundColor: color['brand-strong'], color: '#ffffff' }
        : typeof view === 'number'
          ? nods[view]!.ground
          : envelopeGround

  const readCount = nods.filter((n) => n.read).length
  const seeAll = total > 1 ? { label: `See all ${total}`, onClick: () => setShowAll(true) } : null
  const readLine = readCount === total ? `You’ve read all ${total}` : `You’ve read ${readCount} of ${total}`

  return (
    <div
      ref={rootRef}
      className="gathering-surface flex min-h-(--screen-h) flex-col overflow-x-clip transition-colors duration-300 motion-reduce:transition-none"
      data-occasion={data.occasion ?? undefined}
      data-screen={typeof view === 'number' ? 'nod' : view}
      // The preview has a bar above it (GroupCardPreview).
      style={{ ...ground, '--screen-h': preview ? 'calc(100dvh - 4rem)' : '100dvh' } as React.CSSProperties}
    >
      {(view === 'sealed' || view === 'opened') && (
        <EnvelopeScreen
          data={data}
          nods={nods}
          opened={view === 'opened'}
          readCount={readCount}
          readLine={readLine}
          seeAll={seeAll}
          onOpen={() => show('opened')}
        />
      )}
      {typeof view === 'number' && (
        <NodScreen
          nods={nods}
          index={view}
          seeAll={seeAll}
          mine={reveal.mine}
          onReact={reveal.toggle}
          nextLabel={
            nods[view + 1]
              ? `Next: ${nods[view + 1]!.name}`
              : hasGiftScreen
                ? 'One more thing'
                : data.isRecipient
                  ? 'Say something back'
                  : 'Leave a comment'
          }
          onNext={() => show(view + 1 < total ? view + 1 : hasGiftScreen ? 'gift' : 'end')}
          onBack={() => show(view === 0 ? 'opened' : view - 1)}
        />
      )}
      {view === 'gift' && (
        <GiftScreen
          data={data}
          recipientKey={recipientKey}
          address={address}
          onAddressChange={setAddress}
          onNext={() => show('end')}
          onBack={() => show(total - 1)}
        />
      )}
      {view === 'end' && (
        <EndScreen
          data={data}
          nods={nods}
          recipientKey={recipientKey}
          thankYouNote={reveal.thankYouNote}
          onThanked={reveal.setThankYouNote}
          onSeeAll={() => setShowAll(true)}
        />
      )}
      {view === 'all' && (
        <EveryoneScreen
          nods={nods}
          readLine={readLine}
          skipLabel={hasGiftScreen ? 'Skip to the gift' : 'Skip to the end'}
          onSkip={() => show(hasGiftScreen ? 'gift' : 'end')}
          onClose={() => setShowAll(false)}
        />
      )}
    </div>
  )
}

type SeeAll = { label: string; onClick: () => void } | null

function SeeAllLink({ seeAll, className }: { seeAll: SeeAll; className?: string }) {
  if (!seeAll) return null
  return (
    <button type="button" onClick={seeAll.onClick} className={cn(textLink, className)}>
      {seeAll.label}
    </button>
  )
}

function EnvelopeScreen({
  data,
  nods,
  opened,
  readCount,
  readLine,
  seeAll,
  onOpen,
}: {
  data: EnvelopeData
  nods: EnvelopeNod[]
  opened: boolean
  readCount: number
  readLine: string
  seeAll: SeeAll
  onOpen: () => void
}) {
  const people = nods.filter((n) => !n.isCoverCard).map((n) => n.name)
  const names = namesLine(people)
  const recipient = data.recipientName?.trim()
  const unread = nods.find((n) => !n.read)
  const count = people.length === 1 ? `${names} wrote to you` : `${people.length} people wrote to you`

  let heading: string
  let line: string
  if (opened && readCount > 0) {
    heading = readLine
    line = unread ? 'Pick up where you stopped, or choose someone.' : 'Read them again whenever you like.'
  } else if (!data.isRecipient) {
    heading = `For ${recipient ?? 'someone special'}`
    line = `${names} wrote these.`
  } else {
    heading = opened ? count : recipient ? `${recipient}, this is for you` : 'This is for you'
    line = opened ? `${names}.` : `${names} made you something.`
  }

  const first = readCount > 0 && unread ? unread : nods[0]
  const action = !opened
    ? 'Open it'
    : readCount > 0
      ? unread
        ? `Carry on with ${unread.name}`
        : 'Read them again'
      : nods.length === 1
        ? 'Read it'
        : 'Read the first one'

  return (
    <main
      className="relative flex flex-1 flex-col overflow-hidden"
      style={{ backgroundImage: 'repeating-radial-gradient(circle at 60% 118%, rgba(255,255,255,0.05) 0 44px, transparent 44px 98px)' }}
    >
      {!data.isRecipient && (
        <Link to="/wall" className={cn(textLink, 'absolute left-6 top-3 z-10 text-current lg:left-12')}>
          Back to the wall
        </Link>
      )}
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-8 pb-6 pt-20 sm:pb-11 lg:grid lg:grid-cols-2 lg:grid-rows-[1fr_auto_auto_1fr] lg:gap-x-16 lg:px-16 lg:py-16">
        {/* On a phone the opened card rises over the heading, so the heading steps aside. */}
        <div
          className={cn(
            'flex flex-col gap-3 transition-opacity duration-200 motion-reduce:transition-none lg:row-start-2 lg:gap-6 lg:opacity-100',
            opened && 'opacity-0',
          )}
        >
          <h1 tabIndex={-1} data-screen-heading className="m-0 text-balance break-words text-display-lg outline-none">
            {heading}
          </h1>
          <p className="m-0 max-w-md text-balance text-body-lg lg:text-title lg:font-normal">{line}</p>
        </div>

        <div className="flex flex-1 items-end justify-center pb-6 pt-8 lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:items-center lg:py-0">
          <Envelope data={data} opened={opened} />
        </div>

        <div className="flex flex-col gap-3 lg:row-start-3 lg:items-start lg:pt-9">
          {opened && readCount > 0 && (
            <p aria-hidden="true" className="m-0 text-center text-title-sm lg:hidden">
              {readLine}
            </p>
          )}
          <button type="button" onClick={opened ? first?.open : onOpen} disabled={!first} className={cn(lightButton, 'needs-js w-full lg:w-auto lg:min-w-56')}>
            {action}
          </button>
          {opened && <SeeAllLink seeAll={seeAll} className="justify-center" />}
        </div>
      </div>
      <noscript>
        <style>{'.needs-js{display:none}'}</style>
        <div className="mx-auto max-w-2xl px-8 pb-16">
          <h2 className="text-headline">{data.title ?? 'What everyone wrote'}</h2>
          {data.description && <p>{data.description}</p>}
          {nods.map((n) => (
            <p key={n.nodId} className="whitespace-pre-wrap break-words text-body-lg">
              {n.messageBody}
              <br />
              <strong>{n.name}</strong>
            </p>
          ))}
        </div>
      </noscript>
    </main>
  )
}

const PAPER = { front: color.secondary, flap: color.border, inside: color['paper-edge'] }

/** The envelope: the flap turns back and the card slides out. Every length follows its width. */
function Envelope({ data, opened }: { data: EnvelopeData; opened: boolean }) {
  const cover = hasCover(data.cover) ? data.cover : null
  useCoverFont(cover?.font ?? null)
  const occasion = getOccasion(data.occasion)
  const onPhoto = !!cover?.photoUrl
  const title = data.title || `For ${data.recipientName ?? 'you'}`
  const slide = 'transition-all delay-300 duration-700 ease-out motion-reduce:transition-none'

  return (
    <div
      className={cn('@container relative aspect-[330/230] w-full max-w-[min(330px,46dvh)] lg:max-w-[min(560px,62vh)]', slide, opened && 'lg:translate-y-[30%]')}
      style={cover?.accent ? ({ '--cover-accent': cover.accent } as React.CSSProperties) : undefined}
      data-testid="envelope"
    >
      <div aria-hidden="true" className="absolute inset-0 rounded-xl shadow-2xl" style={{ backgroundColor: PAPER.inside }} />
      <svg
        aria-hidden="true"
        viewBox="0 0 330 160"
        className="absolute inset-x-0 top-0 w-full origin-top [transition:transform_.45s_ease,z-index_0s_.22s] motion-reduce:[transition:none]"
        style={{
          transform: `perspective(1200px) rotateX(${opened ? 180 : 0}deg)`,
          zIndex: opened ? 0 : 3,
        }}
      >
        <path d="M8 0h314q8 0 8 8v12L182 142q-17 13-34 0L0 20V8q0-8 8-8z" fill={PAPER.flap} />
      </svg>
      <div
        aria-hidden={!opened}
        className={cn(
          'absolute left-[5.5%] top-[6%] z-[1] isolate w-[89%] overflow-hidden rounded-xl',
          slide,
          opened ? 'h-[174%] -translate-y-[64%] lg:h-[138%] lg:-translate-y-[60%]' : 'h-[86%]',
          onPhoto ? 'text-white' : 'text-foreground',
        )}
      >
        <CoverBackground cover={cover} veil />
        <div className="flex flex-col items-center gap-[3cqw] px-[6cqw] pt-[9cqw] text-center">
          <span className="inline-flex items-center gap-2 text-body-sm font-semibold">
            {cardLabel(occasion, 'A group nod')}
            {data.hasGift && !data.isRecipient && <GiftMark />}
          </span>
          <span
            className={cn('line-clamp-3 text-balance break-words', TITLE_ROOM, cover?.font ? 'font-normal' : 'font-bold')}
            style={{
              // The title's line is 77cqw: the card's 89%, less its padding.
              fontSize: `min(10.5cqw, ${77 * longestWordFit(title, cover?.font ?? null)}cqw)`,
              lineHeight: 1.2,
              letterSpacing: '-0.02em',
              fontFamily: cover?.font ? fontStack(cover.font) : undefined,
            }}
          >
            {title}
          </span>
          {data.description && <span className="line-clamp-3 max-w-full text-balance break-words text-body-lg">{data.description}</span>}
        </div>
      </div>
      <svg aria-hidden="true" viewBox="0 0 330 230" className="absolute inset-0 z-[2] size-full">
        <path d="M0 12 150 128q15 11 30 0L330 12v208q0 10-10 10H10q-10 0-10-10z" fill={PAPER.front} />
        <path d="M2 226 126 134M328 226 204 134" fill="none" stroke={PAPER.inside} strokeWidth="1.5" />
      </svg>
      <span
        aria-hidden="true"
        className={cn(
          'absolute left-[41%] top-[42%] z-[4] flex aspect-square w-[18%] items-center justify-center rounded-full bg-brand text-white transition-opacity duration-200 motion-reduce:transition-none',
          opened && 'opacity-0',
        )}
      >
        <Heart className="size-[42%] fill-current" />
      </span>
    </div>
  )
}

/** Short nods are set large; long ones step down so they stay comfortable to read. */
function messageSize(length: number): string {
  if (length <= 140) return 'text-title-lg font-normal lg:text-display lg:font-normal'
  if (length <= 320) return 'text-title font-normal lg:text-headline lg:font-normal'
  if (length <= 800) return 'text-title-sm font-normal lg:text-title-lg lg:font-normal'
  return 'text-body-lg lg:text-title-sm lg:font-normal'
}

function NodScreen({
  nods,
  index,
  seeAll,
  mine,
  onReact,
  nextLabel,
  onNext,
  onBack,
}: {
  nods: EnvelopeNod[]
  index: number
  seeAll: SeeAll
  mine: ReadonlySet<string>
  onReact: (nodId: string, emoji: RevealEmoji) => void
  nextLabel: string
  onNext: () => void
  onBack: () => void
}) {
  const nod = nods[index]!
  const next = nods[index + 1]
  const total = nods.length
  const from = railStart(index, total)
  const onDark = nod.ground.color === '#ffffff'

  return (
    <main className="mx-auto flex h-(--screen-h) min-h-[600px] w-full max-w-[1440px] flex-col gap-4 px-5 pb-8 pt-6 lg:grid lg:h-auto lg:min-h-(--screen-h) lg:grid-cols-[180px_minmax(0,1fr)_240px] lg:content-center lg:gap-x-14 lg:gap-y-0 lg:px-12 lg:py-12">
      {total > 1 && <Progress index={index} total={total} />}

      {total > 1 && (
        <nav aria-label="Everyone who signed" className="hidden flex-col self-center lg:row-span-2 lg:row-start-1 lg:flex">
          {nods.slice(from, total > BIG_GROUP ? from + RAIL_SIZE : total).map((n, i) => {
            const here = from + i === index
            return (
              <button
                key={n.nodId}
                type="button"
                onClick={n.open}
                aria-current={here ? 'step' : undefined}
                className={cn('flex min-h-12 items-center gap-3.5 text-left', here ? 'text-title font-bold' : 'text-body-lg font-medium')}
              >
                <span aria-hidden="true" className={cn('size-3 shrink-0 rounded-full border-2 border-current', n.read && 'bg-current')} />
                <span className="truncate">{n.name}</span>
              </button>
            )
          })}
          <SeeAllLink seeAll={seeAll} className="mt-3" />
        </nav>
      )}

      <header className="flex items-center justify-between gap-4 lg:col-start-3 lg:row-start-1 lg:self-end">
        <div aria-live="polite" className="flex min-w-0 items-baseline gap-3 lg:flex-col-reverse lg:gap-2 lg:pb-7">
          <h1 tabIndex={-1} data-screen-heading className="m-0 truncate text-title font-bold outline-none lg:w-full lg:overflow-visible lg:whitespace-normal lg:break-words lg:text-display">
            {nod.name}
          </h1>
          {total > 1 && (
            <span className="shrink-0 text-body font-medium tabular-nums lg:text-body-lg">
              {index + 1} of {total}
            </span>
          )}
        </div>
        <SeeAllLink seeAll={seeAll} className="shrink-0 lg:hidden" />
      </header>

      <div className="relative min-h-0 flex-1 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-[min(640px,72vh)] lg:min-h-[460px]">
        {next && (
          <div
            aria-hidden="true"
            className="absolute inset-0 translate-x-1 translate-y-2 rotate-3 rounded-2xl lg:translate-x-2.5 lg:rotate-2"
            style={paperStyle(next.paper)}
          />
        )}
        <article
          key={nod.nodId}
          // Long nods scroll inside their paper, so the keyboard has to be able to reach it.
          tabIndex={0}
          aria-label={`${nod.name}’s nod`}
          className="absolute inset-0 flex overflow-y-auto rounded-2xl px-7 py-8 shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current lg:p-[clamp(28px,5vw,72px)]"
          style={{ ...paperStyle(nod.paper), color: nod.ink }}
        >
          <div className="m-auto flex w-full flex-col gap-6">
            {nod.photoUrl && (
              <img src={nod.photoUrl} alt={`Photo from ${nod.name}`} className="mx-auto max-h-[38vh] max-w-full rounded-lg object-contain" />
            )}
            <p className={cn('m-0 whitespace-pre-wrap text-pretty break-words', messageSize(nod.messageBody.length))} style={fontStyle(nod.font)}>
              {nod.messageBody}
            </p>
            {nod.audioUrl && <VoiceNote src={nod.audioUrl} secs={nod.audioDurationSecs} name={nod.name} />}
          </div>
        </article>
      </div>

      <div className="flex flex-col gap-5 pt-3 lg:col-start-3 lg:row-start-2 lg:gap-7 lg:self-start lg:pt-0">
        <div className="flex gap-2.5 lg:flex-col">
          {REVEAL_REACTIONS.map(({ emoji, label }) => {
            const on = mine.has(`${nod.nodId}:${emoji}`)
            return (
              <button
                key={emoji}
                type="button"
                aria-pressed={on}
                onClick={() => onReact(nod.nodId, emoji)}
                className="flex min-h-13 flex-1 items-center justify-center gap-2 rounded-full bg-white px-3 text-body font-semibold text-foreground lg:min-h-14 lg:flex-none lg:justify-start lg:gap-3 lg:px-6 lg:text-body-lg"
              >
                {emoji === '❤️' ? (
                  <Heart aria-hidden="true" className={cn('size-5.5', on && 'fill-brand text-brand')} />
                ) : (
                  <Tear className={cn('size-5.5', on && 'fill-info text-info')} />
                )}
                {label}
              </button>
            )
          })}
        </div>
        <div className="flex gap-2.5 lg:flex-col-reverse">
          <button type="button" onClick={onBack} className={lineButton}>
            Back
          </button>
          <button type="button" onClick={onNext} className={cn(onDark ? lightButton : darkButton, 'min-w-0 flex-1 lg:flex-none')}>
            <span className="truncate">{nextLabel}</span>
          </button>
        </div>
      </div>
    </main>
  )
}

function Progress({ index, total }: { index: number; total: number }) {
  if (total > BIG_GROUP) {
    return (
      <div aria-hidden="true" className="relative h-1 shrink-0 overflow-hidden rounded-full lg:hidden">
        <span className="absolute inset-0 bg-current opacity-30" />
        <span className="absolute inset-y-0 left-0 rounded-full bg-current" style={{ width: `${((index + 1) / total) * 100}%` }} />
      </div>
    )
  }
  return (
    <div aria-hidden="true" className="flex shrink-0 gap-1.5 lg:hidden">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn('h-1 flex-1 rounded-full bg-current', i > index && 'opacity-35')} />
      ))}
    </div>
  )
}

function Tear({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" className={className}>
      <path d="M12 3.5c3.4 4.3 5.8 7.4 5.8 10.6a5.8 5.8 0 0 1-11.6 0C6.2 10.9 8.6 7.8 12 3.5z" />
    </svg>
  )
}

const BARS = [10, 18, 26, 14, 30, 22, 34, 16, 24, 12, 28, 36, 20, 14, 26, 32, 18, 10, 22, 30, 16, 24, 12, 18]
const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`

function VoiceNote({ src, secs, name }: { src: string; secs: number | null; name: string }) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [failed, setFailed] = useState(false)
  const progress = secs ? at / secs : 0

  const toggle = () => {
    const audio = audioRef.current
    if (!audio) return
    if (playing) return audio.pause()
    setFailed(false)
    audio.play().catch(() => setFailed(true))
  }

  return (
    <div className="flex items-center gap-3.5">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false)
          setAt(0)
        }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
      />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? `Pause ${name}’s voice note` : `Play ${name}’s voice note`}
        className="flex size-15 shrink-0 items-center justify-center rounded-full bg-brand text-white"
      >
        {playing ? <Pause aria-hidden="true" className="size-6 fill-current" /> : <Play aria-hidden="true" className="ml-1 size-6 fill-current" />}
      </button>
      <div className="flex min-w-0 flex-col gap-1.5">
        <div aria-hidden="true" className="flex h-9 items-center gap-[3px] overflow-hidden">
          {BARS.map((h, i) => (
            <span key={i} className="w-1 shrink-0 rounded-full bg-current" style={{ height: h, opacity: i / BARS.length < progress ? 1 : 0.4 }} />
          ))}
        </div>
        {failed ? (
          <span role="alert" className="text-body-sm">
            This voice note couldn’t play. Try again.
          </span>
        ) : (
          <span className="text-body-sm font-medium tabular-nums">{secs ? `${clock(at)} / ${clock(secs)}` : clock(at)}</span>
        )}
      </div>
    </div>
  )
}

function EveryoneScreen({
  nods,
  readLine,
  skipLabel,
  onSkip,
  onClose,
}: {
  nods: EnvelopeNod[]
  readLine: string
  skipLabel: string
  onSkip: () => void
  onClose: () => void
}) {
  return (
    <main className="mx-auto flex w-full max-w-[1360px] flex-1 flex-col gap-6 px-5 pb-6 pt-9 lg:justify-center lg:gap-8 lg:px-14 lg:py-12">
      <div className="flex items-start justify-between gap-4 lg:items-center">
        <div className="flex flex-col gap-1.5">
          <h1 tabIndex={-1} data-screen-heading className="m-0 text-headline outline-none lg:text-display">
            Everyone who signed
          </h1>
          <p className="m-0 text-body lg:text-body-lg">{readLine}</p>
        </div>
        <div className="flex shrink-0 gap-3">
          <button type="button" onClick={onClose} className={cn(textLink, 'lg:min-h-14 lg:rounded-full lg:border-2 lg:border-current lg:px-7 lg:no-underline')}>
            Close
          </button>
          <button type="button" onClick={onSkip} className={cn(lightButton, 'hidden lg:inline-flex')}>
            {skipLabel}
          </button>
        </div>
      </div>
      <NodTiles nods={nods} excerpts />
      <button type="button" onClick={onSkip} className={cn(lightButton, 'sticky bottom-6 mt-auto shadow-xl lg:hidden')}>
        {skipLabel}
      </button>
    </main>
  )
}
