import { FALLBACK_BG_COLOR } from '@/lib/constants'
import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, useCallback } from 'react'
import {
  Heart,
  Play,
  Pause,
  Trash2,
  MessageCircle,
  Share2,
  Check,
  ArrowLeft,
} from 'lucide-react'
import {
  getNodInteractions,
  toggleReaction,
  deleteNodResponse,
  type ReactionSummary,
  type NodResponse,
} from '@/lib/reactions.functions'
import { ResponseForm } from '@/components/nods/response-form'
import { getPublicNod } from '@/lib/nod-view.functions'
import { getDesignDefaults, type ResolvedDefaults } from '@/lib/assets.functions'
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
    const pageUrl = appUrl ? `${appUrl}/n/${params.nodId}` : ''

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

const FALLBACK_SWATCH_COLOR = '#f7f5f2'

function NoteViewPage() {
  const { nod, defaults } = Route.useLoaderData()
  const [linkCopied, setLinkCopied] = useState(false)

  useEffect(() => {
    if (!nod?.font) return
    const id = `font-public-${nod.id}`
    if (document.getElementById(id)) return

    const safeName = nod.font.familyName.replace(/[^a-zA-Z0-9 _-]/g, '')
    if (nod.font.fileUrl.startsWith('google:')) {
      const family = nod.font.fileUrl.slice('google:'.length).replace(/[^a-zA-Z0-9+ -]/g, '')
      const link = document.createElement('link')
      link.id = id
      link.rel = 'stylesheet'
      link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@300;400;500;600;700&display=swap`
      document.head.appendChild(link)
    } else {
      try {
        const parsed = new URL(nod.font.fileUrl)
        if (parsed.protocol !== 'https:') return
      } catch { return }
      const style = document.createElement('style')
      style.id = id
      style.textContent = `@font-face { font-family: '${safeName}'; src: url('${CSS.escape(nod.font.fileUrl)}'); font-display: swap; }`
      document.head.appendChild(style)
    }
  }, [nod?.font, nod?.id])

  if (!nod) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background">
        <h1 className="font-heading text-2xl font-normal text-foreground">Nod not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This nod may have been deleted or doesn't exist.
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

  const bgStyle: React.CSSProperties = nod.background
    ? nod.background.colorHex
      ? { backgroundColor: nod.background.colorHex }
      : {
          backgroundImage: `url(${nod.background.fileUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
    : resolveDefaultBg(defaults)

  const fontStyle: React.CSSProperties = nod.font
    ? { fontFamily: nod.font.familyName }
    : defaults.font
      ? { fontFamily: defaults.font.familyName }
      : {}

  const swatchStyle: React.CSSProperties = nod.swatch?.previewUrl
    ? {
        backgroundImage: `url(${nod.swatch.previewUrl})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }
    : resolveDefaultSwatch(defaults)

  const publishDate = nod.publishedAt
    ? new Date(nod.publishedAt).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
    : null

  function handleCopyLink() {
    const url = `${window.location.origin}/n/${nod!.id}`
    navigator.clipboard.writeText(url)
    setLinkCopied(true)
    setTimeout(() => setLinkCopied(false), 2000)
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Top bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-border bg-white px-6 py-3">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          >
            <ArrowLeft className="size-3.5" />
            Home
          </Link>
          <h1 className="font-heading text-lg font-normal tracking-tight text-foreground">
            To {nod.recipientName || 'Someone'}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="flex size-9 items-center justify-center rounded-full border border-border transition-colors hover:bg-muted"
          >
            <Heart className="size-4 text-foreground" />
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted"
          >
            {linkCopied ? <Check className="size-3.5" /> : <Share2 className="size-3.5" />}
            {linkCopied ? 'Copied!' : 'Share nod'}
          </button>
        </div>
      </div>

      {/* Full-bleed background with centered nod card */}
      <div
        className="flex-1 overflow-auto px-8 pb-8 pt-[40px]"
        style={bgStyle}
      >
        <div
          className="mx-auto w-full max-w-lg rounded-2xl p-10 shadow-lg"
          style={{ ...swatchStyle, ...fontStyle }}
        >
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
            {nod.messageBody}
          </p>

          {nod.audioUrl && (
            <div className="mt-6">
              <NoteAudioPlayer
                src={nod.audioUrl}
                durationSecs={nod.audioDurationSecs ?? 0}
              />
            </div>
          )}

          {publishDate && (
            <p className="mt-8 text-center text-xs text-foreground/40">
              {publishDate}
            </p>
          )}
        </div>

        <NodInteractions nodId={nod.id} />

        <div className="mx-auto mt-6 flex w-full max-w-lg justify-center">
          <p className="flex items-center gap-1.5 text-xs text-foreground/50">
            Sent with <Heart className="size-3 fill-current text-red-400" /> via{' '}
            <Link to="/" className="font-semibold text-foreground/70 hover:underline">
              Thirdnod
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}

function resolveDefaultBg(defaults: ResolvedDefaults): React.CSSProperties {
  const d = defaults.background
  if (d?.colorHex) return { backgroundColor: d.colorHex }
  if (d?.fileUrl) return { backgroundImage: `url(${d.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  return { backgroundColor: FALLBACK_BG_COLOR }
}

function resolveDefaultSwatch(defaults: ResolvedDefaults): React.CSSProperties {
  const d = defaults.swatch
  if (d?.previewUrl) return { backgroundImage: `url(${d.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
  return { backgroundColor: FALLBACK_SWATCH_COLOR }
}

const EMOJI_OPTIONS = ['❤️', '😊', '🎉', '👏', '🙏', '😍']

function NodInteractions({ nodId }: { nodId: string }) {
  const [reactions, setReactions] = useState<ReactionSummary[]>([])
  const [responses, setResponses] = useState<NodResponse[]>([])
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [toggling, setToggling] = useState<string | null>(null)

  const loadInteractions = useCallback(async () => {
    try {
      const data = await getNodInteractions({ data: nodId })
      setReactions(data.reactions)
      setResponses(data.responses)
      setCurrentUserId(data.currentUserId)
    } catch {
      // interactions are non-critical
    } finally {
      setLoaded(true)
    }
  }, [nodId])

  useEffect(() => {
    loadInteractions()
  }, [loadInteractions])

  const handleToggleReaction = async (emoji: string) => {
    if (!currentUserId || toggling) return
    setToggling(emoji)

    setReactions((prev) => {
      const existing = prev.find((r) => r.emoji === emoji)
      if (existing?.userReacted) {
        const newCount = existing.count - 1
        return newCount <= 0
          ? prev.filter((r) => r.emoji !== emoji)
          : prev.map((r) => (r.emoji === emoji ? { ...r, count: newCount, userReacted: false } : r))
      }
      if (existing) {
        return prev.map((r) => (r.emoji === emoji ? { ...r, count: r.count + 1, userReacted: true } : r))
      }
      return [...prev, { emoji, count: 1, userReacted: true }]
    })

    try {
      await toggleReaction({ data: { nodId, emoji } })
    } catch {
      loadInteractions()
    } finally {
      setToggling(null)
    }
  }

  if (!loaded) return null

  return (
    <div className="mx-auto mt-6 w-full max-w-lg">
      {/* White card for reactions row */}
      <div className="flex items-center justify-between rounded-2xl bg-white px-5 py-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          {EMOJI_OPTIONS.map((emoji) => {
            const reaction = reactions.find((r) => r.emoji === emoji)
            const active = reaction?.userReacted ?? false
            const count = reaction?.count ?? 0

            return (
              <button
                key={emoji}
                type="button"
                onClick={() => handleToggleReaction(emoji)}
                disabled={!currentUserId}
                title={currentUserId ? (active ? 'Remove reaction' : 'React') : 'Sign in to react'}
                className={cn(
                  'flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-all',
                  active
                    ? 'border-brand/40 bg-brand/10'
                    : 'border-border bg-background hover:border-brand/30 hover:bg-brand/5',
                  !currentUserId && 'cursor-default opacity-60',
                )}
              >
                <span>{emoji}</span>
                {count > 0 && (
                  <span className="text-xs tabular-nums text-muted-foreground">{count}</span>
                )}
              </button>
            )
          })}
        </div>
      </div>

      {/* Responses */}
      {responses.length > 0 && (
        <div className="mt-4 space-y-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-foreground/70">
            <MessageCircle className="size-3.5" />
            {responses.length} {responses.length === 1 ? 'response' : 'responses'}
          </p>
          {responses.map((resp) => (
            <div
              key={resp.id}
              className="rounded-xl bg-white px-4 py-3 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-foreground">
                  {resp.userName ?? 'Someone'}
                </span>
                <div className="flex items-center gap-2">
                  {resp.createdAt && (
                    <span className="text-[10px] text-muted-foreground">
                      {new Date(resp.createdAt).toLocaleDateString()}
                    </span>
                  )}
                  {currentUserId && resp.userId === currentUserId && (
                    <DeleteResponseButton
                      responseId={resp.id}
                      onDeleted={loadInteractions}
                    />
                  )}
                </div>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-sm text-foreground/80">
                {resp.responseBody}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Add response form */}
      {currentUserId && (
        <div className="mt-4 flex justify-center">
          <ResponseForm nodId={nodId} onSubmitted={loadInteractions} variant="pill" />
        </div>
      )}
    </div>
  )
}


function DeleteResponseButton({
  responseId,
  onDeleted,
}: {
  responseId: string
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    setDeleting(true)
    try {
      await deleteNodResponse({ data: responseId })
      onDeleted()
    } catch {
      // ignore
    } finally {
      setDeleting(false)
    }
  }

  return (
    <button
      type="button"
      onClick={handleDelete}
      disabled={deleting}
      className="text-muted-foreground transition-colors hover:text-red-500"
      title="Delete response"
    >
      <Trash2 className="size-3" />
    </button>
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
          <span className="text-[10px] tabular-nums text-foreground/60">{fmt(currentTime)}</span>
          <span className="text-[10px] tabular-nums text-foreground/60">{fmt(durationSecs)}</span>
        </div>
      </div>
    </div>
  )
}
