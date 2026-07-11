import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, useCallback } from 'react'
import {
  ArrowLeft,
  Play,
  Pause,
  Trash2,
  MessageCircle,
} from 'lucide-react'
import { getWorkspaceNod } from '@/lib/workspace-nods.functions'
import {
  getNodInteractions,
  toggleReaction,
  deleteNodResponse,
  type ReactionSummary,
  type NodResponse,
} from '@/lib/reactions.functions'
import { ResponseForm } from '@/components/nods/response-form'
import { cn } from '@/lib/utils'

export const Route = createFileRoute(
  '/_protected/workspace/$slug/nods/$nodId',
)({
  loader: ({ params }) =>
    getWorkspaceNod({
      data: { slug: params.slug, nodId: params.nodId },
    }),
  component: WorkspaceNoteDetailPage,
})

const DEFAULT_BG_COLOR = '#fde8da'

function WorkspaceNoteDetailPage() {
  const nod = Route.useLoaderData()
  const { slug } = Route.useParams()

  const bgStyle: React.CSSProperties = nod.backgroundColorHex
    ? { backgroundColor: nod.backgroundColorHex }
    : nod.backgroundFileUrl
      ? {
          backgroundImage: `url(${nod.backgroundFileUrl})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }
      : { backgroundColor: DEFAULT_BG_COLOR }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-2xl px-6 py-8">
        <Link
          to="/workspace/$slug/wall"
          params={{ slug }}
          className="mb-6 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" />
          Back to Wall
        </Link>

        {/* Nod card */}
        <div
          className="overflow-hidden rounded-3xl shadow-lg"
          style={bgStyle}
        >
          <div className="flex flex-col items-center px-6 pb-10 pt-8">
            {nod.recipientName && (
              <p className="mb-6 text-sm text-foreground/70">
                For{' '}
                <span className="font-semibold text-foreground">
                  {nod.recipientName}
                </span>
              </p>
            )}

            <div className="w-full max-w-sm rounded-2xl bg-white/90 p-8 shadow-md backdrop-blur-sm">
              {nod.summary && (
                <p className="mb-3 text-lg font-bold leading-tight text-foreground">
                  {nod.summary}
                </p>
              )}
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                {nod.messageBody}
              </p>
            </div>

            {nod.audioUrl && (
              <div className="mt-4 w-full max-w-sm">
                <NoteAudioPlayer
                  src={nod.audioUrl}
                  durationSecs={nod.audioDurationSecs ?? 0}
                />
              </div>
            )}

            {/* Sender + date */}
            <div className="mt-6 flex items-center gap-3">
              {nod.senderImage ? (
                <img
                  src={nod.senderImage}
                  alt=""
                  className="size-8 rounded-full object-cover"
                />
              ) : (
                <span className="flex size-8 items-center justify-center rounded-full bg-brand/10 text-xs font-bold text-brand">
                  {(nod.senderName ?? '?').charAt(0).toUpperCase()}
                </span>
              )}
              <div>
                {nod.senderName && (
                  <p className="text-sm font-medium text-foreground">
                    {nod.senderName}
                  </p>
                )}
                {nod.publishedAt && (
                  <p className="text-xs text-muted-foreground">
                    {new Date(nod.publishedAt).toLocaleDateString('en-US', {
                      month: 'long',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Reactions + Responses */}
        <NodInteractions nodId={nod.id} />
      </div>
    </div>
  )
}

/* ─── Interactions (reactions + responses) ─────────────────────────────── */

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
      // non-critical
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
          : prev.map((r) =>
              r.emoji === emoji
                ? { ...r, count: newCount, userReacted: false }
                : r,
            )
      }
      if (existing) {
        return prev.map((r) =>
          r.emoji === emoji
            ? { ...r, count: r.count + 1, userReacted: true }
            : r,
        )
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
    <div className="mt-6 flex flex-col items-center gap-4">
      {/* Reaction bar */}
      <div className="flex flex-wrap items-center justify-center gap-2">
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
              title={
                currentUserId
                  ? active
                    ? 'Remove reaction'
                    : 'React'
                  : 'Sign in to react'
              }
              className={cn(
                'flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm transition-all',
                active
                  ? 'border-brand/40 bg-brand/10'
                  : 'border-border bg-white hover:border-brand/30 hover:bg-brand/5',
                !currentUserId && 'cursor-default opacity-60',
              )}
            >
              <span>{emoji}</span>
              {count > 0 && (
                <span className="text-xs tabular-nums text-muted-foreground">
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Responses */}
      {responses.length > 0 && (
        <div className="w-full space-y-3">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <MessageCircle className="size-3.5" />
            {responses.length}{' '}
            {responses.length === 1 ? 'response' : 'responses'}
          </p>
          {responses.map((resp) => (
            <div
              key={resp.id}
              className="rounded-xl border border-border bg-white px-4 py-3"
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
        <ResponseForm nodId={nodId} onSubmitted={loadInteractions} />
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
      className="text-muted-foreground transition-colors hover:text-destructive"
      title="Delete response"
    >
      <Trash2 className="size-3" />
    </button>
  )
}

function NoteAudioPlayer({
  src,
  durationSecs,
}: {
  src: string
  durationSecs: number
}) {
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

  const fmt = (s: number) =>
    `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`

  return (
    <div className="flex items-center gap-3 rounded-xl bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm">
      <button
        type="button"
        onClick={toggle}
        className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-white transition-transform hover:scale-105"
      >
        {playing ? (
          <Pause className="size-3.5" />
        ) : (
          <Play className="ml-0.5 size-3.5" />
        )}
      </button>
      <div className="flex flex-1 flex-col gap-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/10">
          <div
            className="h-full rounded-full bg-brand transition-all"
            style={{
              width:
                durationSecs > 0
                  ? `${(currentTime / durationSecs) * 100}%`
                  : '0%',
            }}
          />
        </div>
        <div className="flex justify-between">
          <span className="text-[10px] tabular-nums text-foreground/60">
            {fmt(currentTime)}
          </span>
          <span className="text-[10px] tabular-nums text-foreground/60">
            {fmt(durationSecs)}
          </span>
        </div>
      </div>
    </div>
  )
}
