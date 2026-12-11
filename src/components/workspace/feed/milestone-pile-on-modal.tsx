import { useState, useCallback } from 'react'
import { useRouter } from '@tanstack/react-router'
import { MessageSquarePlus, Pencil, SmilePlus, ImageIcon, X, Flame } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import { ReactionPicker } from './reaction-picker'
import { GifPicker } from '@/components/ui/gif-picker'
import { AudioRecorder } from '@/components/nods/audio-recorder'
import { MiniAudioPlayer } from '@/components/ui/mini-audio-player'
import { addMilestoneMessage, togglePileOnReaction } from '@/lib/workspace-milestones.functions'
import { uploadMilestoneAudio } from '@/lib/upload.functions'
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
  reactions: ReactionSummary[]
}

export function MilestonePileOnModal({
  slug,
  milestoneEventId,
  celebrantName,
  milestoneType,
  existingMessages,
  currentUserMessage,
  onClose,
}: {
  slug: string
  milestoneEventId: string
  celebrantName: string
  milestoneType: string
  existingMessages?: ExistingMessage[]
  currentUserMessage?: ExistingMessage
  onClose: () => void
}) {
  const router = useRouter()
  const isEditing = !!currentUserMessage
  const [messageBody, setMessageBody] = useState(currentUserMessage?.messageBody ?? '')
  const [gifUrl, setGifUrl] = useState(currentUserMessage?.gifUrl ?? '')
  const [showGifPicker, setShowGifPicker] = useState(false)
  const [audioUrl, setAudioUrl] = useState<string | null>(currentUserMessage?.audioUrl ?? null)
  const [audioDuration, setAudioDuration] = useState<number | null>(currentUserMessage?.audioDuration ?? null)
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null)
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
      let finalAudioUrl = audioUrl
      if (audioBlob) {
        const formData = new FormData()
        formData.append('file', audioBlob, 'recording.webm')
        const { publicUrl } = await uploadMilestoneAudio({ data: formData })
        finalAudioUrl = publicUrl
      }

      const result = await addMilestoneMessage({
        data: {
          slug,
          milestoneEventId,
          messageBody: messageBody.trim(),
          gifUrl: gifUrl.trim() || null,
          audioUrl: finalAudioUrl,
          audioDuration,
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
      setError(err instanceof Error ? err.message : 'Failed to add message')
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

  const othersMessages = existingMessages?.filter((m) => m.id !== currentUserMessage?.id)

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
              You&apos;ve contributed to {streakCelebration} milestones in a row. Keep it going!
            </p>
          </div>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent onClose={onClose}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {isEditing ? (
              <>
                <Pencil className="size-4" />
                Edit your message
              </>
            ) : (
              <>
                <MessageSquarePlus className="size-4" />
                Add your message
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {isEditing ? 'Update' : 'Write'} a {label} message for {celebrantName}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          {othersMessages && othersMessages.length > 0 && (
            <div className="max-h-48 space-y-2.5 overflow-y-auto rounded-lg border border-border bg-muted/30 p-3">
              <p className="mb-1 text-eyebrow uppercase text-muted-foreground">
                Messages so far
              </p>
              {othersMessages.map((msg) => {
                const reactions = msgReactions[msg.id] ?? []
                const userReactedEmojis = reactions.filter((r) => r.userReacted).map((r) => r.emoji)

                return (
                  <div key={msg.id} className="flex gap-2">
                    <Avatar src={msg.authorAvatarUrl} name={msg.authorName} size="xs" />
                    <div className="min-w-0 flex-1">
                      <span className="text-caption font-medium text-foreground">{msg.authorName}</span>
                      <p className="text-caption text-foreground/80">{msg.messageBody}</p>
                      {msg.audioUrl && (
                        <MiniAudioPlayer src={msg.audioUrl} duration={msg.audioDuration} />
                      )}
                      {/* Reactions */}
                      <div className="relative mt-1 flex flex-wrap items-center gap-1">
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
                            <span className="text-caption">{r.emoji}</span>
                            <span>{r.count}</span>
                          </button>
                        ))}
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setPickerOpenFor(pickerOpenFor === msg.id ? null : msg.id)}
                            className="inline-flex size-5 items-center justify-center rounded-full border border-border bg-white text-muted-foreground transition-colors hover:border-brand/20 hover:text-brand"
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
                  </div>
                )
              })}
            </div>
          )}

          <div>
            <label className="mb-1 block text-caption font-medium text-muted-foreground">
              Your message
            </label>
            <Textarea
              value={messageBody}
              onChange={(e) => setMessageBody(e.target.value)}
              placeholder={`Happy ${label}, ${celebrantName}!`}
              rows={3}
              maxLength={5000}
            />
          </div>

          <div>
            {gifUrl ? (
              <div className="relative inline-block">
                <img src={gifUrl} alt="" className="max-h-32 rounded" />
                <button
                  type="button"
                  onClick={() => setGifUrl('')}
                  className="absolute -right-1.5 -top-1.5 rounded-full border border-border bg-white p-0.5 text-muted-foreground shadow-sm hover:text-foreground"
                >
                  <X className="size-3" />
                </button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowGifPicker((v) => !v)}
              >
                <ImageIcon className="mr-1.5 size-3.5" />
                Add GIF
              </Button>
            )}
            {showGifPicker && !gifUrl && (
              <div className="mt-2">
                <GifPicker
                  onSelect={(url) => {
                    setGifUrl(url)
                    setShowGifPicker(false)
                  }}
                  onClose={() => setShowGifPicker(false)}
                />
              </div>
            )}
          </div>

          <AudioRecorder
            audioUrl={audioUrl}
            audioDuration={audioDuration}
            onRecorded={(blob, durationSecs) => {
              setAudioBlob(blob)
              setAudioDuration(durationSecs)
            }}
            onClear={() => {
              setAudioUrl(null)
              setAudioDuration(null)
              setAudioBlob(null)
            }}
          />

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
            {saving ? 'Saving…' : isEditing ? 'Update Message' : 'Add Message'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
