import { useState, useCallback } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Pencil, SmilePlus, PenLine, Send } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import { Avatar } from '@/components/ui/avatar'
import { MiniAudioPlayer } from '@/components/ui/mini-audio-player'
import { ReactionPicker } from '@/components/workspace/feed/reaction-picker'
import { getOccasionIcon, getThemeForEvent } from '@/components/workspace/feed/card-themes'
import {
  addCardMessage,
  addCardMessageReaction,
  removeCardMessageReaction,
} from '@/lib/workspace-cards.functions'
import { Textarea } from '@/components/ui/textarea'

type ReactionSummary = { emoji: string; count: number; userReacted: boolean }

type ExistingMessage = {
  id: string
  authorName: string | null
  authorUserName: string | null
  authorImage: string | null
  messageBody: string
  gifUrl: string | null
  audioUrl: string | null
  audioDuration: number | null
  emojiStamp?: string | null
  reactions: ReactionSummary[]
}

const EMOJI_STAMPS = [
  '⭐', '❤️', '🎉', '✨', '👏', '🔥',
  '🌈', '🌻', '🚀', '👑', '💎', '🎵',
]

const OCCASION_LABEL: Record<string, string> = {
  welcome: 'Welcome card',
  farewell: 'Farewell card',
  get_well: 'Get well card',
  congratulations: 'Congratulations',
  thank_you: 'Thank you card',
  custom: 'Card',
}

const MAX_CHARS = 280

export function AdHocCardSigningModal({
  slug,
  cardEventId,
  title,
  occasionType,
  cardTheme,
  recipientNames,
  existingMessages,
  currentUserMessage,
  onClose,
}: {
  slug: string
  cardEventId: string
  title: string
  occasionType: string
  cardTheme?: string | null
  recipientNames: string[]
  existingMessages?: ExistingMessage[]
  currentUserMessage?: ExistingMessage
  onClose: () => void
}) {
  const router = useRouter()
  const isEditing = !!currentUserMessage
  const [messageBody, setMessageBody] = useState(currentUserMessage?.messageBody ?? '')
  const [emojiStamp, setEmojiStamp] = useState(currentUserMessage?.emojiStamp ?? '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pickerOpenFor, setPickerOpenFor] = useState<string | null>(null)

  const [msgReactions, setMsgReactions] = useState<Record<string, ReactionSummary[]>>(() => {
    const map: Record<string, ReactionSummary[]> = {}
    for (const msg of existingMessages ?? []) {
      if (msg.reactions.length > 0) map[msg.id] = msg.reactions
    }
    return map
  })

  const theme = getThemeForEvent(cardTheme)
  const OccasionIcon = getOccasionIcon(occasionType)
  const occasionLabel = OCCASION_LABEL[occasionType] ?? 'Card'

  const recipientLabel =
    recipientNames.length <= 2
      ? recipientNames.join(' & ')
      : `${recipientNames.slice(0, 2).join(', ')} and ${recipientNames.length - 2} others`

  async function handleSubmit() {
    if (!messageBody.trim()) return
    setSaving(true)
    setError(null)
    try {
      await addCardMessage({
        data: {
          slug,
          cardEventId,
          messageBody: messageBody.trim(),
          gifUrl: null,
          audioUrl: null,
          audioDuration: null,
          emojiStamp: emojiStamp || null,
        },
      })
      router.invalidate()
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to sign the card')
    } finally {
      setSaving(false)
    }
  }

  const handleToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      setMsgReactions((prev) => {
        const current = prev[messageId] ?? []
        const existing = current.find((r) => r.emoji === emoji)
        let updated: ReactionSummary[]
        if (existing?.userReacted) {
          updated = current
            .map((r) => r.emoji === emoji ? { ...r, count: r.count - 1, userReacted: false } : r)
            .filter((r) => r.count > 0)
        } else if (existing) {
          updated = current.map((r) =>
            r.emoji === emoji ? { ...r, count: r.count + 1, userReacted: true } : r,
          )
        } else {
          updated = [...current, { emoji, count: 1, userReacted: true }]
        }
        return { ...prev, [messageId]: updated }
      })

      const current = msgReactions[messageId] ?? []
      const wasReacted = current.find((r) => r.emoji === emoji)?.userReacted

      try {
        if (wasReacted) {
          await removeCardMessageReaction({ data: { slug, messageId, emoji } })
        } else {
          await addCardMessageReaction({ data: { slug, messageId, emoji } })
        }
      } catch {
        setMsgReactions((prev) => {
          const cur = prev[messageId] ?? []
          const ex = cur.find((r) => r.emoji === emoji)
          let reverted: ReactionSummary[]
          if (ex?.userReacted) {
            reverted = cur
              .map((r) => r.emoji === emoji ? { ...r, count: r.count - 1, userReacted: false } : r)
              .filter((r) => r.count > 0)
          } else if (ex) {
            reverted = cur.map((r) =>
              r.emoji === emoji ? { ...r, count: r.count + 1, userReacted: true } : r,
            )
          } else {
            reverted = [...cur, { emoji, count: 1, userReacted: true }]
          }
          return { ...prev, [messageId]: reverted }
        })
      }
    },
    [slug, msgReactions],
  )

  const allMessages = existingMessages ?? []
  const othersMessages = allMessages.filter((m) => m.id !== currentUserMessage?.id)
  const signerCount = allMessages.length
  const signerAvatars = allMessages.slice(0, 6)

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent onClose={onClose} className="max-w-lg gap-0 overflow-hidden p-0">
        {/* ── Card header ── */}
        <div className={cn('bg-gradient-to-b px-6 pb-5 pt-7 text-center', theme.headerGradient)}>
          <div
            className={cn(
              'mx-auto mb-3 flex size-12 items-center justify-center rounded-2xl bg-white shadow-sm',
              theme.accent,
            )}
          >
            <OccasionIcon className="size-5" />
          </div>
          <div className={cn('text-eyebrow uppercase', theme.accent)}>
            {occasionLabel}
          </div>
          <DialogTitle className="mt-1.5 text-title-lg">{title}</DialogTitle>
          <DialogDescription className="mt-1.5">For {recipientLabel}</DialogDescription>

          {signerCount > 0 && (
            <div className="mt-3.5 flex items-center justify-center gap-2">
              <div className="flex -space-x-2">
                {signerAvatars.map((m) => (
                  <Avatar
                    key={m.id}
                    src={m.authorImage}
                    name={m.authorName ?? m.authorUserName}
                    size="xs"
                    className="ring-2 ring-white"
                  />
                ))}
              </div>
              <span className="text-caption text-muted-foreground">
                {signerCount} {signerCount === 1 ? 'person has' : 'people have'} signed
              </span>
            </div>
          )}
        </div>

        {/* ── Existing signatures ── */}
        {othersMessages.length > 0 && (
          <div
            className={cn(
              'max-h-[34vh] space-y-2.5 overflow-y-auto border-t border-border/50 px-5 py-4',
              theme.footerBg,
            )}
          >
            {othersMessages.map((msg) => {
              const reactions = msgReactions[msg.id] ?? msg.reactions
              const userReactedEmojis = reactions.filter((r) => r.userReacted).map((r) => r.emoji)
              const authorName = msg.authorName ?? msg.authorUserName ?? 'Team Member'

              return (
                <div
                  key={msg.id}
                  className={cn('rounded-xl border bg-white p-3', theme.signatureBorder)}
                >
                  <div className="flex items-center gap-2">
                    <Avatar src={msg.authorImage} name={authorName} size="xs" />
                    <span className="text-caption font-semibold text-foreground">{authorName}</span>
                    {msg.emojiStamp && <span className="ml-auto text-body-lg">{msg.emojiStamp}</span>}
                  </div>

                  <p className="mt-1.5 text-body leading-relaxed text-foreground/80">
                    {msg.messageBody.length > 280
                      ? `${msg.messageBody.slice(0, 277)}…`
                      : msg.messageBody}
                  </p>

                  {msg.gifUrl && (
                    <img src={msg.gifUrl} alt="" className="mt-2 max-h-28 rounded-lg" loading="lazy" />
                  )}

                  {msg.audioUrl && (
                    <MiniAudioPlayer src={msg.audioUrl} duration={msg.audioDuration} />
                  )}

                  {/* Reactions */}
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    {reactions.map((r) => (
                      <button
                        key={r.emoji}
                        type="button"
                        onClick={() => handleToggleReaction(msg.id, r.emoji)}
                        className={cn(
                          'inline-flex items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-micro transition-colors',
                          r.userReacted
                            ? 'border-brand/30 bg-brand/5 text-brand-strong'
                            : 'border-border bg-white text-muted-foreground hover:border-brand/20',
                        )}
                      >
                        <span>{r.emoji}</span>
                        <span>{r.count}</span>
                      </button>
                    ))}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setPickerOpenFor(pickerOpenFor === msg.id ? null : msg.id)}
                        className="inline-flex size-5 items-center justify-center rounded-full border border-border bg-white text-muted-foreground transition-colors hover:border-brand/20 hover:text-brand"
                        aria-label="Add reaction"
                      >
                        <SmilePlus className="size-3" />
                      </button>
                      {pickerOpenFor === msg.id && (
                        <ReactionPicker
                          userReactions={userReactedEmojis}
                          onToggle={(emoji) => {
                            handleToggleReaction(msg.id, emoji)
                            setPickerOpenFor(null)
                          }}
                          onClose={() => setPickerOpenFor(null)}
                        />
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}

        {/* ── Compose ── */}
        <div className="border-t border-border bg-white px-5 py-4">
          <label className="mb-2 flex items-center gap-1.5 text-caption font-semibold text-foreground">
            {isEditing ? <Pencil className="size-3.5 text-brand" /> : <PenLine className="size-3.5 text-brand" />}
            {isEditing ? 'Edit your signature' : 'Add your signature'}
          </label>

          <div className="rounded-xl border border-border transition-all focus-within:border-brand focus-within:ring-2 focus-within:ring-brand/15">
            <Textarea
              value={messageBody}
              onChange={(e) => {
                if (e.target.value.length <= MAX_CHARS) setMessageBody(e.target.value)
              }}
              placeholder={`Write your message for ${recipientLabel}...`}
              rows={2}
              className="resize-none border-0 bg-transparent shadow-none focus-visible:ring-0"
            />
            <div className="flex items-center justify-between px-3 pb-2">
              {emojiStamp ? (
                <span className="text-caption text-muted-foreground">
                  Stamp <span className="text-body-lg align-middle">{emojiStamp}</span>
                </span>
              ) : (
                <span className="text-caption text-muted-foreground">Add a stamp below</span>
              )}
              <span
                className={cn(
                  'text-micro tabular-nums',
                  messageBody.length > MAX_CHARS * 0.9 ? 'text-destructive-strong' : 'text-muted-foreground',
                )}
              >
                {messageBody.length}/{MAX_CHARS}
              </span>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-1.5">
            {EMOJI_STAMPS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setEmojiStamp(emojiStamp === emoji ? '' : emoji)}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg border text-body-lg transition-all hover:scale-105',
                  emojiStamp === emoji
                    ? 'border-brand bg-accent'
                    : 'border-border bg-white hover:border-brand/30',
                )}
                aria-pressed={emojiStamp === emoji}
              >
                {emoji}
              </button>
            ))}
          </div>

          {error && <p className="mt-2 text-caption text-destructive-strong">{error}</p>}

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-lg border border-border px-4 py-2 text-body font-medium text-foreground transition-colors hover:bg-muted/50 disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={saving || !messageBody.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-brand px-4 py-2 text-body font-semibold text-white transition-colors hover:bg-brand/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="size-4" />
              {saving ? 'Saving…' : isEditing ? 'Update signature' : 'Sign the card'}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
