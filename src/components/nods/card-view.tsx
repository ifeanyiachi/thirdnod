import { useState, useEffect } from 'react'
import { FALLBACK_BG_COLOR } from '@/lib/constants'
import { CardAudioPlayer } from '@/components/nods/card-audio-player'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { ReactionSummary, NodResponse } from '@/lib/reactions.functions'

export interface GroupCard {
  nodId: string
  isCoverCard: boolean | null
  messageBody: string
  contributorName: string | null
  photoUrl: string | null
  audioUrl: string | null
  audioDurationSecs: number | null
  background: { colorHex: string | null; fileUrl: string | null } | null
  swatch: { previewUrl: string | null } | null
  font: { familyName: string; fileUrl: string } | null
}

const EMOJI_OPTIONS = ['❤️', '😊', '🎉', '👏', '🙏', '😍'] as const

export function CardView({
  card,
  cardId,
  reactions,
  responses,
  isAuthenticated,
  onReaction,
  onReply,
}: {
  card: GroupCard
  cardId: string
  reactions: ReactionSummary[]
  responses: NodResponse[]
  isAuthenticated: boolean
  onReaction: (nodId: string, emoji: string) => void
  onReply: (nodId: string, body: string) => Promise<void>
}) {
  const [showPicker, setShowPicker] = useState(false)
  const [showReply, setShowReply] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [sendingReply, setSendingReply] = useState(false)

  useEffect(() => {
    if (!card.font) return
    const safeName = card.font.familyName.replace(/[^a-zA-Z0-9 _-]/g, '')
    const id = `font-card-${cardId}-${safeName.replace(/\s+/g, '-')}`
    if (document.getElementById(id)) return

    if (card.font.fileUrl.startsWith('google:')) {
      const family = card.font.fileUrl.slice('google:'.length).replace(/[^a-zA-Z0-9+ -]/g, '')
      const link = document.createElement('link')
      link.id = id
      link.rel = 'stylesheet'
      link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@300;400;500;600;700&display=swap`
      document.head.appendChild(link)
    } else {
      try {
        const parsed = new URL(card.font.fileUrl)
        if (parsed.protocol !== 'https:') return
      } catch { return }
      const style = document.createElement('style')
      style.id = id
      style.textContent = `@font-face { font-family: '${safeName}'; src: url('${CSS.escape(card.font.fileUrl)}'); font-display: swap; }`
      document.head.appendChild(style)
    }
  }, [card.font, cardId])

  const bgStyle: React.CSSProperties = card.background
    ? card.background.colorHex
      ? { backgroundColor: card.background.colorHex }
      : card.background.fileUrl
        ? { backgroundImage: `url(${card.background.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
        : { backgroundColor: FALLBACK_BG_COLOR }
    : { backgroundColor: FALLBACK_BG_COLOR }

  return (
    <div
      className="mx-auto w-full max-w-sm rounded-2xl p-8 shadow-md"
      style={{
        ...bgStyle,
        ...(card.font ? { fontFamily: card.font.familyName } : {}),
        ...(card.swatch?.previewUrl
          ? {
              backgroundImage: `url(${card.swatch.previewUrl})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : {}),
      }}
    >
      {card.isCoverCard && (
        <Label variant="overline" className="mb-3 text-center text-foreground/40">
          From everyone
        </Label>
      )}
      <p className={cn(
        'whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground',
        card.isCoverCard && 'text-center text-base',
      )}>
        {card.messageBody}
      </p>
      {card.photoUrl && (
        <img
          src={card.photoUrl}
          alt=""
          className="mt-4 w-full rounded-xl object-cover"
          style={{ maxHeight: 240 }}
        />
      )}
      {card.audioUrl && (
        <CardAudioPlayer audioUrl={card.audioUrl} duration={card.audioDurationSecs} />
      )}
      {!card.isCoverCard && card.contributorName && (
        <p className="mt-4 text-right text-xs text-foreground/60">
          — {card.contributorName}
        </p>
      )}

      {/* Reactions */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {reactions.map((r) => (
          <button
            key={r.emoji}
            type="button"
            onClick={() => onReaction(card.nodId, r.emoji)}
            disabled={!isAuthenticated}
            className={cn(
              'flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs transition-all',
              r.userReacted
                ? 'border-brand/30 bg-brand/10'
                : 'border-foreground/10 bg-white/60 hover:bg-white/80',
              !isAuthenticated && 'cursor-default',
            )}
          >
            <span>{r.emoji}</span>
            <span className="tabular-nums text-foreground/60">{r.count}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setShowPicker(!showPicker)}
          disabled={!isAuthenticated}
          className={cn(
            'flex size-7 items-center justify-center rounded-full border border-foreground/10 bg-white/60 text-xs transition-all hover:bg-white/80',
            !isAuthenticated && 'cursor-default opacity-50',
          )}
          title={isAuthenticated ? 'Add reaction' : 'Sign in to react'}
        >
          +
        </button>
      </div>
      {showPicker && (
        <div className="mt-2 flex items-center gap-1 rounded-full border border-foreground/10 bg-card px-2 py-1 shadow-sm">
          {EMOJI_OPTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => {
                onReaction(card.nodId, emoji)
                setShowPicker(false)
              }}
              className="rounded-full p-1 text-base transition-transform hover:scale-125"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Responses */}
      {responses.length > 0 && (
        <div className="mt-3 space-y-2">
          {responses.map((r) => (
            <div key={r.id} className="rounded-lg bg-white/50 px-3 py-2 text-xs">
              <p className="text-foreground">{r.responseBody}</p>
              {r.userName && (
                <p className="mt-1 text-foreground/40">— {r.userName}</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Reply form */}
      {isAuthenticated && !card.isCoverCard && (
        <>
          {!showReply ? (
            <button
              type="button"
              onClick={() => setShowReply(true)}
              className="mt-2 text-xs font-medium text-foreground/40 transition-colors hover:text-foreground/60"
            >
              Reply
            </button>
          ) : (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply..."
                maxLength={2000}
                className="h-8 flex-1 rounded-full border border-foreground/10 bg-white/60 px-3 text-xs text-foreground placeholder:text-foreground/30 focus:outline-none focus:ring-1 focus:ring-brand/20"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!replyText.trim() || sendingReply) return
                  setSendingReply(true)
                  try {
                    await onReply(card.nodId, replyText.trim())
                    setReplyText('')
                    setShowReply(false)
                  } catch { /* reply failed silently */ }
                  setSendingReply(false)
                }}
                disabled={!replyText.trim() || sendingReply}
                className="h-8 rounded-full bg-foreground px-3 text-xs font-medium text-background transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                Send
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
