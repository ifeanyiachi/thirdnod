import { useState, useCallback, useRef } from 'react'
import { Send, X, Plus, ChevronDown, Loader2, ImageIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { MemberPicker, type PickableMember } from '@/components/workspace/member-picker'
import { createFeedPost } from '@/lib/workspace-feed.functions'
import { uploadFeedMedia } from '@/lib/upload.functions'
import { cn } from '@/lib/utils'
import { Textarea } from '@/components/ui/textarea'

type ValueOption = {
  id: string
  name: string
  emoji: string | null
  color: string | null
}

type PointsInfo = {
  allowanceRemaining: number
  monthlyAllowance: number
  recognitionMode: string | null
  peerRecognitionPointsRequirement: string | null
}

export function FeedComposer({
  slug,
  members,
  values,
  points,
  currentUser,
  onPostCreated,
  forceExpanded = false,
  initialRecipientId,
  onClose,
}: {
  slug: string
  members: PickableMember[]
  values: ValueOption[]
  points: PointsInfo
  currentUser: { id: string; name?: string | null; image?: string | null }
  onPostCreated: () => void
  /** Render the form directly without the collapsed "Recognize someone…" trigger (e.g. inside a modal). */
  forceExpanded?: boolean
  /** Pre-select a recipient by userId (used when forceExpanded). */
  initialRecipientId?: string
  /** Called when the user dismisses the form; falls back to collapsing when omitted. */
  onClose?: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const [recipient, setRecipient] = useState<PickableMember | null>(
    () =>
      (initialRecipientId
        ? members.find((m) => m.userId === initialRecipientId)
        : null) ?? null,
  )
  const [message, setMessage] = useState('')
  const [selectedValueIds, setSelectedValueIds] = useState<string[]>([])
  const pointsReq = points.peerRecognitionPointsRequirement ?? 'optional'
  const [pointsToSend, setPointsToSend] = useState(pointsReq === 'required' ? 1 : 0)
  const [showValuePicker, setShowValuePicker] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mediaPreview, setMediaPreview] = useState<string | null>(null)
  const [mediaUploading, setMediaUploading] = useState(false)
  const [uploadedMedia, setUploadedMedia] = useState<{
    url: string
    type: 'image' | 'gif'
    width: number | null
    height: number | null
  } | null>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const gifInputRef = useRef<HTMLInputElement>(null)

  const showPoints =
    points.recognitionMode !== 'cash' && points.monthlyAllowance > 0 && pointsReq !== 'disabled'
  const maxPoints = Math.min(points.allowanceRemaining, 100)
  const textContent = message.replace(/<[^>]*>/g, '').trim()
  const canSend =
    textContent.length > 0 &&
    recipient !== null &&
    (pointsReq !== 'required' || pointsToSend > 0)

  const resetForm = useCallback(() => {
    setRecipient(null)
    setMessage('')
    setSelectedValueIds([])
    setPointsToSend(pointsReq === 'required' ? 1 : 0)
    setShowValuePicker(false)
    setError(null)
    setExpanded(false)
    if (mediaPreview) URL.revokeObjectURL(mediaPreview)
    setMediaPreview(null)
    setMediaUploading(false)
    setUploadedMedia(null)
  }, [mediaPreview, pointsReq])

  const handleMediaSelect = async (file: File, isGif: boolean) => {
    const maxSize = isGif ? 10 : 5
    if (file.size > maxSize * 1024 * 1024) {
      setError(`File too large (max ${maxSize}MB)`)
      return
    }

    if (mediaPreview) URL.revokeObjectURL(mediaPreview)
    setMediaPreview(URL.createObjectURL(file))
    setUploadedMedia(null)
    setMediaUploading(true)
    setError(null)

    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('slug', slug)
      const result = await uploadFeedMedia({ data: formData })
      setUploadedMedia({
        url: result.publicUrl,
        type: result.mediaType,
        width: result.width,
        height: result.height,
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
      if (mediaPreview) URL.revokeObjectURL(mediaPreview)
      setMediaPreview(null)
    } finally {
      setMediaUploading(false)
    }
  }

  const removeMedia = () => {
    if (mediaPreview) URL.revokeObjectURL(mediaPreview)
    setMediaPreview(null)
    setUploadedMedia(null)
    setMediaUploading(false)
    if (imageInputRef.current) imageInputRef.current.value = ''
    if (gifInputRef.current) gifInputRef.current.value = ''
  }

  const handleSubmit = async () => {
    if (!canSend || sending || mediaUploading) return
    setSending(true)
    setError(null)
    try {
      await createFeedPost({
        data: {
          slug,
          recipientUserId: recipient!.userId,
          messageBody: message,
          valueIds: selectedValueIds.length > 0 ? selectedValueIds : undefined,
          pointsToSend: pointsToSend > 0 ? pointsToSend : undefined,
          mediaUrl: uploadedMedia?.url,
          mediaType: uploadedMedia?.type,
          mediaWidth: uploadedMedia?.width ?? undefined,
          mediaHeight: uploadedMedia?.height ?? undefined,
        },
      })
      resetForm()
      onPostCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setSending(false)
    }
  }

  const toggleValue = (id: string) => {
    setSelectedValueIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : prev.length < 5 ? [...prev, id] : prev,
    )
  }

  const dismiss = () => (onClose ? onClose() : resetForm())

  if (!expanded && !forceExpanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        className="flex w-full items-center gap-3 rounded-xl border border-border bg-white px-4 py-3 text-left shadow-sm transition-shadow hover:shadow-md"
      >
        <Avatar
          src={currentUser.image}
          name={currentUser.name}
          size="md"
        />
        <span className="flex-1 text-body text-muted-foreground">
          Recognize someone...
        </span>
        <span className="rounded-lg bg-brand px-3 py-1.5 text-caption font-semibold text-white">
          <Send className="size-3" />
        </span>
      </button>
    )
  }

  return (
    <div className="rounded-xl border border-border bg-white shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Avatar
            src={currentUser.image}
            name={currentUser.name}
            size="md"
          />
          <span className="text-body font-medium text-foreground">
            {currentUser.name ?? 'You'}
          </span>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="space-y-3 px-4 py-3">
        {/* Recipient picker */}
        <div>
          <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
            Recognize
          </label>
          <MemberPicker
            members={members}
            currentUserId={currentUser.id}
            selected={recipient}
            onSelect={setRecipient}
          />
        </div>

        {/* Message */}
        <div>
          <label className="mb-1.5 block text-caption font-medium text-muted-foreground">
            Message
          </label>
          <Textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="What did they do that was great?"
            rows={3}
            maxLength={5000}
            className="resize-none py-2.5"
          />
          <div className="mt-1 text-right text-micro tabular-nums text-muted-foreground">
            {message.length.toLocaleString()}/5,000
          </div>
          {/* Media preview */}
          {mediaPreview && (
            <div className="relative mt-2 inline-block">
              <img
                src={mediaPreview}
                alt="Upload preview"
                className="max-h-48 rounded-lg border border-border object-contain"
              />
              {mediaUploading && (
                <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/40">
                  <Loader2 className="size-6 animate-spin text-white" />
                </div>
              )}
              <button
                type="button"
                onClick={removeMedia}
                className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-foreground text-background shadow-sm transition-colors hover:bg-foreground/80"
              >
                <X className="size-3" />
              </button>
            </div>
          )}
          {/* Hidden file inputs */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleMediaSelect(file, false)
            }}
          />
          <input
            ref={gifInputRef}
            type="file"
            accept="image/gif"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) handleMediaSelect(file, true)
            }}
          />
        </div>

        {/* Value tags */}
        <div>
          <div className="flex flex-wrap items-center gap-1.5">
            {selectedValueIds.map((vid) => {
              const v = values.find((val) => val.id === vid)
              if (!v) return null
              return (
                <Badge
                  key={vid}
                  variant="brand"
                  shape="pill"
                  className="cursor-pointer"
                  onClick={() => toggleValue(vid)}
                >
                  {v.emoji && <span>{v.emoji}</span>}
                  {v.name}
                  <X className="ml-0.5 size-3" />
                </Badge>
              )
            })}
            {values.length > 0 && selectedValueIds.length < 5 && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowValuePicker((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-border px-2.5 py-1 text-caption text-muted-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
                >
                  <Plus className="size-3" />
                  Add value
                  <ChevronDown className="size-3" />
                </button>
                {showValuePicker && (
                  <ValuePickerDropdown
                    values={values}
                    selectedIds={selectedValueIds}
                    onToggle={toggleValue}
                    onClose={() => setShowValuePicker(false)}
                  />
                )}
              </div>
            )}
          </div>
        </div>

        {/* Points + actions row */}
        <div className="flex flex-wrap items-center gap-3">
          {showPoints && (
            <div className="flex items-center gap-2">
              <label className="text-caption text-muted-foreground">Points:</label>
              {pointsReq === 'required' && points.allowanceRemaining <= 0 ? (
                <span className="text-caption text-destructive">
                  Your points allowance has been used. You cannot post until it resets.
                </span>
              ) : (
                <>
                  <input
                    type="number"
                    min={pointsReq === 'required' ? 1 : 0}
                    max={maxPoints}
                    value={pointsToSend}
                    onChange={(e) => {
                      const minVal = pointsReq === 'required' ? 1 : 0
                      setPointsToSend(
                        Math.min(Math.max(minVal, Number(e.target.value) || 0), maxPoints),
                      )
                    }}
                    className="w-16 rounded-md border border-border px-2 py-1 text-center text-caption tabular-nums text-foreground focus:outline-none focus:ring-1 focus:ring-border"
                  />
                  <span className="text-micro text-muted-foreground">
                    {pointsReq === 'required'
                      ? 'Points are required'
                      : `of ${points.allowanceRemaining} remaining`}
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <p className="text-caption text-destructive">{error}</p>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center gap-2 border-t border-border px-4 py-3">
        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          disabled={!!mediaPreview || mediaUploading || sending}
          className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
          title="Add image"
        >
          <ImageIcon className="size-4" />
        </button>
        <button
          type="button"
          onClick={() => gifInputRef.current?.click()}
          disabled={!!mediaPreview || mediaUploading || sending}
          className="rounded-md px-1.5 py-1 text-caption font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40 disabled:cursor-not-allowed"
          title="Add GIF"
        >
          GIF
        </button>
        <div className="flex-1" />
        <Button
          variant="ghost"
          size="sm"
          onClick={dismiss}
          disabled={sending}
        >
          Cancel
        </Button>
        <Button
          size="sm"
          onClick={handleSubmit}
          disabled={!canSend || sending || mediaUploading}
          className="gap-1.5"
        >
          {sending ? (
            <>
              <Loader2 className="size-3.5 animate-spin" />
              Posting...
            </>
          ) : (
            <>
              <Send className="size-3.5" />
              Post
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

function ValuePickerDropdown({
  values,
  selectedIds,
  onToggle,
  onClose,
}: {
  values: ValueOption[]
  selectedIds: string[]
  onToggle: (id: string) => void
  onClose: () => void
}) {
  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-10" onClick={onClose} />
      <div className="absolute left-0 top-full z-20 mt-1 max-h-48 w-56 overflow-y-auto rounded-lg border border-border bg-card py-1 shadow-lg">
        {values.map((v) => {
          const selected = selectedIds.includes(v.id)
          return (
            <button
              key={v.id}
              type="button"
              onClick={() => onToggle(v.id)}
              className={cn(
                'flex w-full items-center gap-2 px-3 py-2 text-left text-caption transition-colors',
                selected
                  ? 'bg-brand/5 font-medium text-brand-strong'
                  : 'text-foreground hover:bg-muted/60',
              )}
            >
              {v.emoji && <span>{v.emoji}</span>}
              <span className="flex-1">{v.name}</span>
              {selected && <span className="text-brand">✓</span>}
            </button>
          )
        })}
      </div>
    </>
  )
}

// ── Mobile FAB ───────────────────────────────────────────────────────────

export function ComposerFAB({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed bottom-6 right-6 z-30 flex size-14 items-center justify-center rounded-full bg-brand text-white shadow-lg transition-transform hover:scale-105 active:scale-95 sm:hidden"
      aria-label="Recognize someone"
    >
      <Plus className="size-6" />
    </button>
  )
}
