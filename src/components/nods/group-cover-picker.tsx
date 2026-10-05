import { useId, useState } from 'react'
import { Check, ImagePlus, X } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { cn } from '@/lib/utils'
import { uploadGroupCoverPhoto } from '@/lib/upload.functions'
import { COVER_ACCENTS, type CoverDesign, type CoverFont, type GroupCoverData } from '@/lib/group-cover'
import { CoverBackground, useCoverFont } from './group-cover'

/** The organizer's cover choices as stored on `group_nods`. */
export type CoverChoice = {
  designId: string | null
  accent: string | null
  fontId: string | null
  photoUrl: string | null
}

export type CoverOptions = {
  designs: CoverDesign[]
  fonts: { modern: CoverFont | null; handwritten: CoverFont | null }
}

/** Turns stored choices into what <GroupCover /> draws, using the picker's options. */
export function coverFromChoice(choice: CoverChoice, options: CoverOptions): GroupCoverData {
  const design = options.designs.find((d) => d.id === choice.designId) ?? null
  const fonts = [options.fonts.modern, options.fonts.handwritten]
  return {
    designId: design?.id ?? null,
    pattern: design?.pattern ?? null,
    imageUrl: design?.pattern ? null : (design?.imageUrl ?? null),
    accent: choice.accent ?? design?.accent ?? null,
    font: fonts.find((f) => f?.id === choice.fontId) ?? null,
    photoUrl: choice.photoUrl,
  }
}

/** A design as a small swatch, in the given accent. */
function DesignSwatch({ design, accent, className }: { design: CoverDesign; accent: string | null; className?: string }) {
  return (
    <span
      className={cn('relative isolate block overflow-hidden', className)}
      style={{ '--cover-accent': accent ?? design.accent ?? '#c2553a' } as React.CSSProperties}
    >
      <CoverBackground
        cover={{ designId: design.id, pattern: design.pattern, imageUrl: design.imageUrl, accent: null, font: null, photoUrl: null }}
      />
    </span>
  )
}

/** "Quick" row under the preview: a few designs for the occasion, one tap each. */
export function CoverQuickPicks({
  designs,
  choice,
  onPick,
  onCustomize,
}: {
  designs: CoverDesign[]
  choice: CoverChoice
  onPick: (designId: string) => void
  onCustomize: () => void
}) {
  return (
    <div className="flex items-center gap-2">
      {designs.slice(0, 4).map((design) => {
        const selected = !choice.photoUrl && choice.designId === design.id
        return (
          <button
            key={design.id}
            type="button"
            onClick={() => onPick(design.id)}
            aria-label={`${design.name} cover`}
            aria-pressed={selected}
            className={cn(
              'rounded-xl p-0.5 transition-all',
              selected ? 'ring-2 ring-[var(--gather-accent)]' : 'ring-1 ring-[var(--gather-seat-dim)] hover:ring-[var(--gather-accent)]/50',
            )}
          >
            <DesignSwatch design={design} accent={choice.accent} className="size-10 rounded-[10px]" />
          </button>
        )
      })}
      <button
        type="button"
        onClick={onCustomize}
        className="ml-1 text-sm font-medium text-[var(--gather-accent)] underline-offset-4 hover:underline"
      >
        Customize cover
      </button>
    </div>
  )
}

type Tab = 'design' | 'photo' | 'text'

/** The cover pane: Design (grid + accent), Photo, Text (name style). */
export function CoverPicker({
  options,
  designs,
  choice,
  onChange,
  recipientName,
}: {
  options: CoverOptions
  /** Designs in display order (the occasion's first). */
  designs: CoverDesign[]
  choice: CoverChoice
  onChange: (next: Partial<CoverChoice>) => void
  recipientName: string
}) {
  const ids = useId()
  const [tab, setTab] = useState<Tab>('design')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useCoverFont(options.fonts.modern)
  useCoverFont(options.fonts.handwritten)

  const handlePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError(null)
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const { publicUrl } = await uploadGroupCoverPhoto({ data: formData })
      onChange({ photoUrl: publicUrl })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload the photo')
    } finally {
      setUploading(false)
    }
  }

  const nameStyles = [
    { key: 'classic', label: 'Classic', font: null },
    { key: 'modern', label: 'Modern', font: options.fonts.modern },
    { key: 'handwritten', label: 'Handwritten', font: options.fonts.handwritten },
  ].filter((s) => s.key === 'classic' || s.font)

  const tabs: [Tab, string][] = [
    ['design', 'Design'],
    ['photo', 'Photo'],
    ['text', 'Text'],
  ]

  return (
    <div className="space-y-5">
      <div role="tablist" aria-label="Cover options" className="flex gap-1 border-b border-[var(--gather-seat-dim)]">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            id={`${ids}-tab-${key}`}
            aria-selected={tab === key}
            aria-controls={`${ids}-panel-${key}`}
            onClick={() => setTab(key)}
            className={cn(
              '-mb-px border-b-2 px-3 pb-2.5 pt-1 text-sm font-medium transition-colors',
              tab === key
                ? 'border-[var(--gather-accent)] text-[var(--gather-ink)]'
                : 'border-transparent text-[var(--gather-ink-soft)] hover:text-[var(--gather-ink)]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'design' && (
        <div role="tabpanel" id={`${ids}-panel-design`} aria-labelledby={`${ids}-tab-design`} className="space-y-5">
          {choice.photoUrl && (
            <p className="rounded-xl bg-[var(--gather-card)]/70 px-3 py-2 text-xs text-[var(--gather-ink-soft)]">
              Your photo is showing. Picking a design removes it.
            </p>
          )}
          <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
            {designs.map((design) => {
              const selected = !choice.photoUrl && choice.designId === design.id
              return (
                <button
                  key={design.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onChange({ designId: design.id, photoUrl: null })}
                  className={cn(
                    'relative flex flex-col gap-1.5 rounded-2xl border p-1.5 text-left transition-all',
                    selected
                      ? 'border-[var(--gather-accent)] ring-1 ring-[var(--gather-accent)]/40'
                      : 'border-[var(--gather-seat-dim)] hover:border-[var(--gather-accent)]/50',
                  )}
                >
                  <DesignSwatch design={design} accent={choice.accent} className="aspect-[4/3] w-full rounded-xl" />
                  <span className="px-1 pb-0.5 text-xs font-medium text-[var(--gather-ink)]">{design.name}</span>
                  {selected && (
                    <span className="absolute right-2.5 top-2.5 flex size-5 items-center justify-center rounded-full bg-[var(--gather-accent)] text-white">
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          <div>
            <p id={`${ids}-accent`} className="text-sm font-medium text-[var(--gather-ink)]">
              Colour
            </p>
            <div role="radiogroup" aria-labelledby={`${ids}-accent`} className="mt-2 flex flex-wrap gap-2.5">
              {COVER_ACCENTS.map((hex) => {
                const selected = choice.accent === hex
                return (
                  <button
                    key={hex}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={hex}
                    onClick={() => onChange({ accent: selected ? null : hex })}
                    className={cn(
                      'flex size-8 items-center justify-center rounded-full ring-offset-2 ring-offset-[var(--gather-surface)] transition-all',
                      selected ? 'ring-2 ring-[var(--gather-ink)]' : 'hover:scale-110',
                    )}
                    style={{ backgroundColor: hex }}
                  >
                    {selected && <Check className="size-3.5 text-white" />}
                  </button>
                )
              })}
            </div>
            <p className="mt-1.5 text-xs text-[var(--gather-ink-soft)]">
              {choice.accent ? 'Tap it again to use the design’s own colour.' : 'Using the design’s own colour.'}
            </p>
          </div>
        </div>
      )}

      {tab === 'photo' && (
        <div role="tabpanel" id={`${ids}-panel-photo`} aria-labelledby={`${ids}-tab-photo`} className="space-y-3">
          {error && (
            <p className="rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-xs text-destructive">{error}</p>
          )}
          {choice.photoUrl ? (
            <div className="flex items-center gap-3 rounded-2xl border border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/60 p-3">
              <img src={choice.photoUrl} alt="" className="size-16 rounded-xl object-cover" />
              <p className="flex-1 text-sm text-[var(--gather-ink)]">Your photo is on the cover.</p>
              <button
                type="button"
                onClick={() => onChange({ photoUrl: null })}
                className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-sm text-[var(--gather-ink-soft)] hover:bg-[var(--gather-ink)]/8 hover:text-destructive"
              >
                <X className="size-4" />
                Remove
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border border-dashed border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50 px-4 py-8 text-center transition-colors hover:border-[var(--gather-accent)]">
              {uploading ? <Spinner className="size-5" /> : <ImagePlus className="size-6 text-[var(--gather-accent)]" />}
              <span className="text-sm font-medium text-[var(--gather-ink)]">
                {uploading ? 'Uploading…' : `Add a photo of ${recipientName || 'them'}`}
              </span>
              <span className="text-xs text-[var(--gather-ink-soft)]">JPG, PNG or WebP. It replaces the design.</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhoto} disabled={uploading} className="sr-only" />
            </label>
          )}
        </div>
      )}

      {tab === 'text' && (
        <div role="tabpanel" id={`${ids}-panel-text`} aria-labelledby={`${ids}-tab-text`}>
          <p id={`${ids}-style`} className="text-sm font-medium text-[var(--gather-ink)]">
            Name style
          </p>
          <div role="radiogroup" aria-labelledby={`${ids}-style`} className="mt-2 grid gap-2.5 sm:grid-cols-3">
            {nameStyles.map((style) => {
              const selected = (style.font?.id ?? null) === choice.fontId
              return (
                <button
                  key={style.key}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChange({ fontId: style.font?.id ?? null })}
                  className={cn(
                    'flex flex-col items-start gap-1 rounded-2xl border px-4 py-3 text-left transition-all',
                    selected
                      ? 'border-[var(--gather-accent)] bg-[var(--gather-card)] ring-1 ring-[var(--gather-accent)]/40'
                      : 'border-[var(--gather-seat-dim)] bg-[var(--gather-card)]/50 hover:border-[var(--gather-accent)]/50',
                  )}
                >
                  <span
                    className={cn('truncate text-2xl text-[var(--gather-ink)]', !style.font && 'font-heading')}
                    style={style.font ? { fontFamily: `'${style.font.familyName}', serif` } : undefined}
                  >
                    {recipientName || 'Ada'}
                  </span>
                  <span className="text-xs text-[var(--gather-ink-soft)]">{style.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
