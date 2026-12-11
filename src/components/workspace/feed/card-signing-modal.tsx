import { useState, useCallback } from 'react'
import { useRouter } from '@tanstack/react-router'
import { PenLine, Pencil, SmilePlus, Flame } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { CardSigningLayout } from './card-signing-layout'
import { ReactionPicker } from './reaction-picker'
import { addMilestoneMessage, togglePileOnReaction } from '@/lib/workspace-milestones.functions'
import { Textarea } from '@/components/ui/textarea'

type ReactionSummary = { emoji: string; count: number; userReacted: boolean }

type ExistingMessage = {
  id: string
  authorName: string
  authorAvatarUrl: string | null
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

const MAX_CHARS = 280

export function CardSigningModal({
  slug,
  milestoneEventId,
  celebrantName,
  celebrantImage,
  milestoneType,
  cardTheme,
  existingMessages,
  currentUserMessage,
  onClose,
}: {
  slug: string
  milestoneEventId: string
  celebrantName: string
  celebrantImage?: string | null
  milestoneType: string
  cardTheme?: string | null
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
  const [streakCelebration, setStreakCelebration] = useState<number | null>(null)
  const [pickerOpenFor, setPickerOpenFor] = useState<string | null>(null)

  const [msgReactions, setMsgReactions] = useState<Record<string, ReactionSummary[]>>(() => {
    const map: Record<string, ReactionSummary[]> = {}
    for (const msg of existingMessages ?? []) {
      if (msg.reactions.length > 0) map[msg.id] = msg.reactions
    }
    return map
  })

  const label = milestoneType === 'birthday' ? 'birthday' : 'milestone'

  async function handleSubmit() {
    if (!messageBody.trim()) return
    setSaving(true)
    setError(null)
    try {
      const result = await addMilestoneMessage({
        data: {
          slug,
          milestoneEventId,
          messageBody: messageBody.trim(),
          gifUrl: null,
          audioUrl: null,
          audioDuration: null,
          emojiStamp: emojiStamp || null,
          celebrationFormat: 'card_signing',
        },
      })
      if (result?.streakCount) {
        setStreakCelebration(result.streakCount)
        setTimeout(() => {
          router.invalidate()
          onClose()
        }, 2500)
        return
      }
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

      try {
        await togglePileOnReaction({ data: { slug, messageId, emoji } })
      } catch {
        setMsgReactions((prev) => {
          const current = prev[messageId] ?? []
          const existing = current.find((r) => r.emoji === emoji)
          let reverted: ReactionSummary[]
          if (existing?.userReacted) {
            reverted = current
              .map((r) => r.emoji === emoji ? { ...r, count: r.count - 1, userReacted: false } : r)
              .filter((r) => r.count > 0)
          } else if (existing) {
            reverted = current.map((r) =>
              r.emoji === emoji ? { ...r, count: r.count + 1, userReacted: true } : r,
            )
          } else {
            reverted = [...current, { emoji, count: 1, userReacted: true }]
          }
          return { ...prev, [messageId]: reverted }
        })
      }
    },
    [slug],
  )

  const othersMessages = existingMessages?.filter((m) => m.id !== currentUserMessage?.id) ?? []

  const messagesWithReactions = othersMessages.map((m) => ({
    ...m,
    reactions: msgReactions[m.id] ?? m.reactions,
  }))

  if (streakCelebration) {
    return (
      <Dialog open onOpenChange={(open) => { if (!open) { router.invalidate(); onClose() } }}>
        <DialogContent onClose={() => { router.invalidate(); onClose() }}>
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <div className="mb-3 flex items-center justify-center gap-1 text-display font-normal">
              <Flame className="size-10 text-orange-500" />
            </div>
            <p className="text-title-sm font-semibold text-foreground">
              {streakCelebration}-milestone streak!
            </p>
            <p className="mt-1 text-body text-muted-foreground">
              You&apos;ve signed {streakCelebration} cards in a row. Keep it going!
            </p>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent onClose={onClose} className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isEditing ? (
              <>
                <Pencil className="size-4" />
                Edit your signature
              </>
            ) : (
              <>
                <PenLine className="size-4" />
                Sign the card
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {isEditing ? 'Update' : 'Add'} your signature to {celebrantName}&apos;s {label} card
          </DialogDescription>
        </DialogHeader>

        <div className="mt-3 max-h-[50vh] overflow-y-auto">
          <CardSigningLayout
            themeSlug={cardTheme}
            celebrantName={celebrantName}
            celebrantImage={celebrantImage}
            milestoneType={milestoneType}
            messages={messagesWithReactions}
            compact
          >
            {/* Reaction picker overlays on signature cards */}
            {messagesWithReactions.length > 0 && (
              <div className="space-y-1">
                {messagesWithReactions.map((msg) => {
                  const reactions = msgReactions[msg.id] ?? msg.reactions
                  const userReactedEmojis = reactions.filter((r) => r.userReacted).map((r) => r.emoji)

                  return (
                    <div key={msg.id} className="flex items-center gap-1">
                      <span className="text-micro text-muted-foreground">{msg.authorName}:</span>
                      <div className="relative flex flex-wrap items-center gap-0.5">
                        {reactions.map((r) => (
                          <button
                            key={r.emoji}
                            type="button"
                            onClick={() => handleToggleReaction(msg.id, r.emoji)}
                            className={cn(
                              'inline-flex items-center gap-0.5 rounded-full border px-1 py-0 text-micro transition-colors',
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
                            className="inline-flex size-4 items-center justify-center rounded-full border border-border bg-white text-muted-foreground transition-colors hover:border-brand/20 hover:text-brand"
                          >
                            <SmilePlus className="size-2.5" />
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
          </CardSigningLayout>
        </div>

        {/* Compose area */}
        <div className="mt-3 space-y-3 rounded-lg border border-border bg-muted/20 p-3">
          <div>
            <label className="mb-1 block text-caption font-medium text-muted-foreground">
              Your signature
            </label>
            <Textarea
              value={messageBody}
              onChange={(e) => {
                if (e.target.value.length <= MAX_CHARS) setMessageBody(e.target.value)
              }}
              placeholder={`Happy ${label}, ${celebrantName}!`}
              rows={2}
              className="resize-none"
            />
            <div className="mt-0.5 flex justify-end">
              <span
                className={cn(
                  'text-micro tabular-nums',
                  messageBody.length > MAX_CHARS * 0.9
                    ? 'text-destructive-strong'
                    : 'text-muted-foreground',
                )}
              >
                {messageBody.length}/{MAX_CHARS}
              </span>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
              Add a stamp
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EMOJI_STAMPS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => setEmojiStamp(emojiStamp === emoji ? '' : emoji)}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-lg border text-body-lg transition-colors',
                    emojiStamp === emoji
                      ? 'border-brand bg-brand/10 ring-1 ring-brand/30'
                      : 'border-border bg-white hover:border-brand/30',
                  )}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <p className="text-caption text-destructive-strong">{error}</p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="brand"
            onClick={handleSubmit}
            disabled={saving || !messageBody.trim()}
          >
            {saving ? 'Saving…' : isEditing ? 'Update Signature' : 'Sign the Card'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
