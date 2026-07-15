import { useState, useRef } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Star, ImagePlus, X, Loader2, Calendar } from 'lucide-react'
import { createSpotlight } from '@/lib/workspace-spotlight.functions'
import { uploadFeedMedia } from '@/lib/upload.functions'
import { MemberMultiPicker } from './member-multi-picker'
import type { PickableMember } from './member-picker'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type Value = {
  id: string
  name: string
  description: string | null
  emoji: string | null
  color: string | null
  displayOrder: number | null
  isActive: boolean | null
}

type ComposerData = {
  requireApproval: boolean
  defaultPinDurationHours: number
  maxPointsPerSpotlight: number
  monthlySpotlightBudget: number | null
  monthlySpotlightBudgetUsed: number
  defaultDistributionMode: 'each' | 'split'
  recognitionMode: string | null
}

const PIN_OPTIONS = [
  { label: 'No pin', value: 0 },
  { label: '1 day', value: 24 },
  { label: '3 days', value: 72 },
  { label: '1 week', value: 168 },
] as const

export function SpotlightComposer({
  slug,
  currentUserId,
  members,
  values,
  composerData,
}: {
  slug: string
  currentUserId: string
  members: PickableMember[]
  values: Value[]
  composerData: ComposerData
}) {
  const navigate = useNavigate()

  const [recipients, setRecipients] = useState<PickableMember[]>([])
  const [message, setMessage] = useState('')
  const [summary, setSummary] = useState('')
  const [selectedValueIds, setSelectedValueIds] = useState<string[]>([])
  const [points, setPoints] = useState(0)
  const [distributionMode, setDistributionMode] = useState<'each' | 'split'>(
    composerData.defaultDistributionMode,
  )
  const [pinDuration, setPinDuration] = useState(
    composerData.defaultPinDurationHours,
  )
  const [scheduledAt, setScheduledAt] = useState('')

  const [heroUrl, setHeroUrl] = useState<string | null>(null)
  const [heroUploading, setHeroUploading] = useState(false)
  const imageInputRef = useRef<HTMLInputElement>(null)

  const [submitting, setSubmitting] = useState(false)
  const [savingDraft, setSavingDraft] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isScheduled = scheduledAt.length > 0
  const canSubmit = message.trim().length > 0 && recipients.length > 0

  const budgetRemaining =
    composerData.monthlySpotlightBudget != null
      ? composerData.monthlySpotlightBudget -
        composerData.monthlySpotlightBudgetUsed
      : null

  function getButtonLabel() {
    if (composerData.requireApproval) return 'Submit for Approval'
    if (isScheduled) return 'Schedule Spotlight'
    return 'Publish Spotlight'
  }

  async function handleImageSelect(file: File) {
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be under 5 MB')
      return
    }
    setHeroUploading(true)
    setError(null)
    try {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('slug', slug)
      const result = await uploadFeedMedia({ data: formData })
      setHeroUrl(result.publicUrl)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed')
    } finally {
      setHeroUploading(false)
    }
  }

  async function handleSubmit(isDraft: boolean) {
    if (!isDraft && !canSubmit) return

    const setter = isDraft ? setSavingDraft : setSubmitting
    setter(true)
    setError(null)

    try {
      await createSpotlight({
        data: {
          slug,
          messageBody: message,
          summary: summary.trim() || undefined,
          recipientUserIds: recipients.map((r) => r.userId),
          valueIds: selectedValueIds.length ? selectedValueIds : undefined,
          heroImageUrl: heroUrl ?? undefined,
          pointsPerRecipient: points > 0 ? points : undefined,
          pointsDistributionMode:
            points > 0 ? distributionMode : undefined,
          pinDurationHours: pinDuration > 0 ? pinDuration : undefined,
          scheduledAt: isScheduled ? new Date(scheduledAt).toISOString() : undefined,
        },
      })
      navigate({ to: '/workspace/$slug/feed', params: { slug } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setter(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      {/* Recipients */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">
          Recipients
        </label>
        <MemberMultiPicker
          members={members}
          currentUserId={currentUserId}
          selected={recipients}
          onSelect={setRecipients}
          max={20}
        />
      </div>

      {/* Summary / title */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">
          Title{' '}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <input
          type="text"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder="e.g. Outstanding Q2 Performance"
          maxLength={150}
          className="w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>

      {/* Message */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">
          Message
        </label>
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Tell everyone why these people deserve the spotlight…"
          rows={8}
          maxLength={30000}
          className="w-full resize-none rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
        />
      </div>

      {/* Hero image */}
      <div>
        <label className="mb-1.5 block text-sm font-medium text-foreground">
          Hero Image{' '}
          <span className="font-normal text-muted-foreground">(optional)</span>
        </label>
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) handleImageSelect(file)
            e.target.value = ''
          }}
        />
        {heroUrl ? (
          <div className="relative overflow-hidden rounded-lg border border-border">
            <img
              src={heroUrl}
              alt="Hero preview"
              className="aspect-video w-full object-cover"
            />
            <button
              type="button"
              onClick={() => setHeroUrl(null)}
              className="absolute right-2 top-2 rounded-full bg-black/50 p-1 text-white transition-colors hover:bg-black/70"
            >
              <X className="size-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            disabled={heroUploading}
            className="flex w-full items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border py-8 text-sm text-muted-foreground transition-colors hover:border-brand/50 hover:text-foreground"
          >
            {heroUploading ? (
              <>
                <Loader2 className="size-5 animate-spin" />
                Uploading…
              </>
            ) : (
              <>
                <ImagePlus className="size-5" />
                Click to upload (max 5 MB)
              </>
            )}
          </button>
        )}
      </div>

      {/* Value tags */}
      {values.length > 0 && (
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Values{' '}
            <span className="font-normal text-muted-foreground">(optional, max 5)</span>
          </label>
          <div className="flex flex-wrap gap-2">
            {values.map((v) => {
              const selected = selectedValueIds.includes(v.id)
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    setSelectedValueIds((prev) =>
                      selected
                        ? prev.filter((id) => id !== v.id)
                        : prev.length < 5
                          ? [...prev, v.id]
                          : prev,
                    )
                  }
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                    selected
                      ? 'border-brand bg-brand/10 text-brand'
                      : 'border-border text-muted-foreground hover:border-brand/50 hover:text-foreground',
                  )}
                >
                  {v.emoji && <span>{v.emoji}</span>}
                  {v.name}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Points */}
      {composerData.recognitionMode !== 'cash' && (
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Points{' '}
            <span className="font-normal text-muted-foreground">
              (max {composerData.maxPointsPerSpotlight} per spotlight
              {budgetRemaining != null && ` · ${budgetRemaining} budget remaining`})
            </span>
          </label>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={0}
              max={composerData.maxPointsPerSpotlight}
              value={points}
              onChange={(e) => setPoints(Math.max(0, Number(e.target.value)))}
              className="w-28 rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-border"
            />
            {recipients.length > 1 && (
              <div className="flex rounded-lg border border-border">
                <button
                  type="button"
                  onClick={() => setDistributionMode('each')}
                  className={cn(
                    'px-3 py-1.5 text-xs font-medium transition-colors',
                    distributionMode === 'each'
                      ? 'bg-brand/10 text-brand'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Each
                </button>
                <button
                  type="button"
                  onClick={() => setDistributionMode('split')}
                  className={cn(
                    'px-3 py-1.5 text-xs font-medium transition-colors',
                    distributionMode === 'split'
                      ? 'bg-brand/10 text-brand'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  Split
                </button>
              </div>
            )}
            {points > 0 && recipients.length > 1 && (
              <span className="text-xs text-muted-foreground">
                {distributionMode === 'split'
                  ? `${Math.floor(points / recipients.length)} pts per person`
                  : `${points * recipients.length} pts total`}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Pin duration */}
      <div className="flex flex-wrap gap-6">
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Pin to feed
          </label>
          <select
            value={pinDuration}
            onChange={(e) => setPinDuration(Number(e.target.value))}
            className="rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-border"
          >
            {PIN_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Schedule */}
        <div>
          <label className="mb-1.5 block text-sm font-medium text-foreground">
            Schedule{' '}
            <span className="font-normal text-muted-foreground">(optional)</span>
          </label>
          <div className="relative">
            <Calendar className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="datetime-local"
              value={scheduledAt}
              onChange={(e) => setScheduledAt(e.target.value)}
              min={new Date().toISOString().slice(0, 16)}
              className="rounded-lg border border-border bg-transparent py-2 pl-9 pr-3 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-border"
            />
            {scheduledAt && (
              <button
                type="button"
                onClick={() => setScheduledAt('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      {/* Actions */}
      <div className="flex gap-3 border-t border-border pt-6">
        <Button
          onClick={() => handleSubmit(false)}
          disabled={!canSubmit || submitting || savingDraft}
          className="gap-1.5"
        >
          <Star className="size-4" />
          {submitting ? 'Submitting…' : getButtonLabel()}
        </Button>
        <Button
          variant="outline"
          onClick={() => handleSubmit(true)}
          disabled={submitting || savingDraft || recipients.length === 0}
        >
          {savingDraft ? 'Saving…' : 'Save Draft'}
        </Button>
      </div>
    </div>
  )
}
