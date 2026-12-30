import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { Play, Pause } from 'lucide-react'
import {
  addNodResponse,
  deleteNodResponse,
  getNodInteractions,
  toggleReaction,
} from '@/lib/reactions.functions'
import { getPublicNod, reportPublicNod } from '@/lib/nod-view.functions'
import { getDesignDefaults } from '@/lib/assets.functions'
import { getGuestKey } from '@/lib/guest-key'
import { useCoverFont } from '@/components/nods/group-cover'
import { useWhatsAppOpened } from '@/components/nods/use-whatsapp-opened'
import { GiftMark, PinboardPage, StaffPick, Tape } from '@/components/pinboard/board'
import { backgroundStyle, fontStyle, paperInk, paperStyle, resolvePaper } from '@/components/pinboard/design'
import { CommentThread, SendANodCard, ReactionsPanel, useInteractions } from '@/components/pinboard/interactions'
import { Button, buttonVariants } from '@/components/ui/app-button'
import { chipVariants } from '@/components/ui/chip'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/n/$nodId')({
  loader: async ({ params }) => {
    const [nod, defaults] = await Promise.all([
      getPublicNod({ data: params.nodId }),
      getDesignDefaults(),
    ])
    return { nod, defaults }
  },
  component: NoteViewPage,
  head: ({ loaderData, params }) => {
    const n = loaderData?.nod
    const title = n?.summary
      ? `${n.summary} — Thirdnod`
      : n?.recipientName
        ? `A nod for ${n.recipientName} — Thirdnod`
        : 'Thirdnod'
    const description = n?.summary
      ? n.summary
      : 'A heartfelt nod shared via Thirdnod'
    const appUrl = n?.appUrl || ''
    const ogImageUrl = appUrl ? `${appUrl}/api/og/${params.nodId}` : ''
    const pageUrl = appUrl ? `${appUrl}/n/${n?.slug ?? params.nodId}` : ''

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'article' },
        ...(pageUrl ? [{ property: 'og:url', content: pageUrl }] : []),
        ...(ogImageUrl
          ? [
              { property: 'og:image', content: ogImageUrl },
              { property: 'og:image:width', content: '1200' },
              { property: 'og:image:height', content: '630' },
            ]
          : []),
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        ...(ogImageUrl ? [{ name: 'twitter:image', content: ogImageUrl }] : []),
      ],
    }
  },
})

type PublicNod = NonNullable<ReturnType<typeof Route.useLoaderData>['nod']>

function NoteViewPage() {
  const { nod, defaults } = Route.useLoaderData()
  useWhatsAppOpened('nodId', nod?.id)
  const font = nod ? (nod.font ?? defaults.font) : null
  useCoverFont(font)

  if (!nod) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
        <h1 className="text-title-lg text-foreground">Nod not found</h1>
        <p className="mt-2 text-body text-muted-foreground">
          This nod may have been deleted or doesn't exist.
        </p>
        <Link
          to="/"
          className={cn(buttonVariants(), 'mt-6')}
        >
          Go home
        </Link>
      </div>
    )
  }

  const paper = resolvePaper(nod.swatch, defaults)
  const { ink, soft, rule, chip } = paperInk(paper)
  const recipient = nod.recipientName || 'someone special'
  const sentOn = nod.publishedAt
    ? new Date(nod.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : null

  return (
    <PinboardPage>
      {/* The nod, on the background the sender chose */}
      <section
        aria-label={`Nod for ${recipient}`}
        className="px-[clamp(16px,4vw,40px)] pb-[72px] pt-6"
        style={backgroundStyle(nod.background, defaults)}
      >
        <div className="mx-auto flex max-w-[1160px] flex-col gap-9">
          <Link
            to="/wall"
            className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'self-start no-underline')}
          >
            ← Back to the wall
          </Link>

          <article
            className="relative w-full max-w-[720px] -rotate-[0.6deg] self-center rounded-2xl px-[clamp(24px,5vw,60px)] pb-8 pt-[52px] shadow-[0_30px_50px_-24px_rgba(60,30,10,0.5)]"
            style={{ ...paperStyle(paper), color: ink, ...fontStyle(font) }}
          >
            <Tape rotate={-3} className="-top-3.5 h-8 w-[140px]" />
            {nod.featured && <StaffPick className="-left-[30px] -top-[30px] size-20 -rotate-12 text-title-lg font-normal" />}
            {nod.hasGift && (
              <span
                className="absolute right-[18px] top-[18px] inline-flex size-10 items-center justify-center rounded-full"
                style={{ backgroundColor: chip }}
              >
                <GiftMark size={20} />
              </span>
            )}
            <h1 className="sr-only">A nod for {recipient}</h1>
            <p className="m-0 whitespace-pre-wrap break-words text-title-sm font-normal">{nod.messageBody}</p>

            {nod.audioUrl && (
              <div className="mt-6 font-sans">
                <NoteAudioPlayer src={nod.audioUrl} durationSecs={nod.audioDurationSecs ?? 0} />
              </div>
            )}

            {(sentOn || nod.tags.length > 0) && (
              <div
                className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-dashed pt-4 font-sans text-body-sm"
                style={{ color: soft, borderColor: rule }}
              >
                {sentOn && <span>Sent {sentOn}</span>}
                {sentOn && nod.tags.length > 0 && <span aria-hidden="true">·</span>}
                {nod.tags.map((tag) => (
                  <Link
                    key={tag}
                    to="/wall"
                    search={{ search: tag }}
                    className="rounded-full px-2.5 py-1.5 no-underline"
                    style={{ color: soft, backgroundColor: chip }}
                  >
                    #{tag}
                  </Link>
                ))}
              </div>
            )}
          </article>
        </div>
      </section>

      <NodConversation nod={nod} />
    </PinboardPage>
  )
}

function NodConversation({ nod }: { nod: PublicNod }) {
  const [api] = useState(() => ({
    load: () => getNodInteractions({ data: { nodId: nod.id, guestKey: getGuestKey() } }),
    toggle: (emoji: string) => toggleReaction({ data: { nodId: nod.id, emoji, guestKey: getGuestKey() } }),
    add: (responseBody: string, guestName?: string) =>
      addNodResponse({ data: { nodId: nod.id, responseBody, guestName, guestKey: getGuestKey() } }),
    remove: (responseId: string) => deleteNodResponse({ data: { responseId, guestKey: getGuestKey() } }),
  }))
  const { reactions, responses, currentUserId, canInteract, loaded, toggleReaction: toggle, post, deleteResponse } =
    useInteractions(api)

  const names = [nod.recipientName, nod.senderName].filter(Boolean).join(' and ')

  return (
    <main className="mx-auto max-w-[1240px] px-[clamp(16px,4vw,40px)] pb-[88px] pt-12">
      <div className="flex flex-wrap items-start gap-10">
        {loaded ? (
          <CommentThread
            responses={responses}
            signedIn={!!currentUserId}
            canInteract={canInteract}
            placeholder={names ? `Write a comment to ${names}…` : 'Write a comment…'}
            onPost={post}
            onDelete={deleteResponse}
            className="min-w-0 flex-[999_1_560px]"
          />
        ) : (
          <div className="min-h-[200px] min-w-0 flex-[999_1_560px] rounded-3xl border border-border bg-white" />
        )}

        <aside className="flex flex-[1_1_300px] flex-col gap-6">
          {loaded && <ReactionsPanel reactions={reactions} canInteract={canInteract} onToggle={toggle} />}
          <ShareActions nodId={nod.id} slug={nod.slug} signedIn={!!currentUserId} />
          <SendANodCard fromNodId={nod.id} />
        </aside>
      </div>
    </main>
  )
}

const REPORT_REASONS = [
  { value: 'inappropriate', label: 'Inappropriate' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Something else' },
] as const

function ShareActions({ nodId, slug, signedIn }: { nodId: string; slug: string | null; signedIn: boolean }) {
  const [copied, setCopied] = useState(false)
  const [reporting, setReporting] = useState(false)
  const [reported, setReported] = useState(false)

  const url = () => `${window.location.origin}/n/${slug ?? nodId}`

  const copy = async () => {
    await navigator.clipboard.writeText(url())
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ url: url() })
      } catch {
        // dismissed
      }
    } else {
      await copy()
    }
  }

  const report = async (reason: (typeof REPORT_REASONS)[number]['value']) => {
    try {
      await reportPublicNod({ data: { nodId, reason } })
      setReported(true)
    } finally {
      setReporting(false)
    }
  }


  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2.5">
        <Button variant="outline" onClick={copy}>
          {copied ? 'Link copied' : 'Copy link'}
        </Button>
        <Button variant="outline" onClick={share}>
          Share
        </Button>
        {signedIn && !reported && (
          <button
            type="button"
            aria-expanded={reporting}
            onClick={() => setReporting((v) => !v)}
            className="px-2 py-3 text-body text-ink-soft underline"
          >
            Report
          </button>
        )}
      </div>
      {reporting && (
        <div role="group" aria-label="Why are you reporting this nod?" className="flex flex-wrap gap-2">
          {REPORT_REASONS.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => report(r.value)}
              className={chipVariants()}
            >
              {r.label}
            </button>
          ))}
        </div>
      )}
      {reported && (
        <p role="status" className="m-0 text-body-sm text-ink-soft">
          Thanks. Our team will take a look.
        </p>
      )}
    </div>
  )
}

function NoteAudioPlayer({ src, durationSecs }: { src: string; durationSecs: number }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)

  useEffect(() => {
    return () => {
      audioRef.current?.pause()
    }
  }, [])

  const toggle = () => {
    if (!audioRef.current) {
      audioRef.current = new Audio(src)
      audioRef.current.onended = () => {
        setPlaying(false)
        setCurrentTime(0)
      }
      audioRef.current.ontimeupdate = () => {
        setCurrentTime(Math.floor(audioRef.current!.currentTime))
      }
    }

    if (playing) {
      audioRef.current.pause()
      setPlaying(false)
    } else {
      audioRef.current.play()
      setPlaying(true)
    }
  }

  const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`

  return (
    <div className="flex items-center gap-3 rounded-xl bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm">
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? 'Pause voice note' : 'Play voice note'}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-transform hover:scale-105"
      >
        {playing ? <Pause className="size-3.5" /> : <Play className="ml-0.5 size-3.5" />}
      </button>
      <div className="flex flex-1 flex-col gap-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{
              width: durationSecs > 0 ? `${(currentTime / durationSecs) * 100}%` : '0%',
            }}
          />
        </div>
        <div className="flex justify-between">
          <span className="text-micro tabular-nums text-foreground/60">{fmt(currentTime)}</span>
          <span className="text-micro tabular-nums text-foreground/60">{fmt(durationSecs)}</span>
        </div>
      </div>
    </div>
  )
}
