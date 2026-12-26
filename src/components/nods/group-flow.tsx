import { useId, useState } from 'react'
import { ChevronDown, ImagePlus } from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { fontStack, useLoadFonts } from '@/lib/hooks/use-load-fonts'
import { COVER_ACCENTS, type CoverFont } from '@/lib/group-cover'
import type { Person } from '@/lib/group-invite-links'
import type { OccasionKey } from '@/lib/occasions'
import { uploadGroupCoverPhoto } from '@/lib/upload.functions'
import { cn } from '@/lib/utils'
import { DesignSwatch, type CoverChoice, type CoverOptions } from './group-cover-picker'

/** Pieces shared by the Group Nod create steps and the invite page they end on. */

const pill = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-full disabled:cursor-default disabled:opacity-45'

export const flow = {
  input:
    'min-h-12 w-full min-w-0 rounded-xl border border-muted-foreground/70 bg-card px-4 text-body-lg font-medium text-foreground placeholder:text-muted-foreground',
  label: 'flex flex-col gap-2 text-body-lg font-semibold text-foreground',
  optional: 'font-medium text-muted-foreground',
  primary: cn(pill, 'min-h-13 bg-gather-accent px-8 text-title-sm text-white'),
  outline: cn(pill, 'min-h-12 border-[1.5px] border-gather-accent bg-card px-6 text-body-lg font-semibold text-gather-accent'),
  neutral: cn(pill, 'min-h-13 border-[1.5px] border-muted-foreground/70 bg-card px-8 text-title-sm text-foreground'),
  error: 'text-body font-medium text-destructive-strong',
}

/** The white page: header on top, the step on the left, the nod on the right. */
export function FlowPage({
  occasion,
  back,
  aside,
  wide = false,
  children,
}: {
  occasion: OccasionKey | null
  back: React.ReactNode
  aside: React.ReactNode
  /** The invite page gives more room to the left. */
  wide?: boolean
  children: React.ReactNode
}) {
  return (
    <main
      className="gathering-surface flex min-h-screen flex-col gap-6 bg-card px-5 pb-10 pt-5 text-foreground md:px-10 xl:px-14"
      data-occasion={occasion ?? undefined}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {back}
        <span aria-hidden="true" className="h-5 w-px bg-paper-edge" />
        <span className="text-body-lg font-bold">New Group Nod</span>
      </div>
      <div className="flex flex-col gap-10 lg:flex-row lg:items-start lg:justify-between lg:gap-16">
        <div className={cn('flex w-full min-w-0 flex-1 flex-col gap-5 lg:pt-6', wide ? 'lg:max-w-[700px]' : 'lg:max-w-[500px]')}>
          {children}
        </div>
        <div className={cn('flex w-full min-w-0 flex-col items-center gap-5', wide ? 'lg:w-[340px]' : 'lg:w-[45%] lg:max-w-[580px]')}>
          {aside}
        </div>
      </div>
    </main>
  )
}

export const flowBackClass = 'inline-flex min-h-11 cursor-pointer items-center gap-2 text-body-lg font-semibold text-foreground'

const FACES = 8

/** Who's signing, under the nod. `names` leaves out the organizer. */
export function Signers({ names }: { names: string[] }) {
  if (names.length === 0) return null
  const all = ['You', ...names]
  const shown = all.length > FACES ? all.slice(0, FACES - 1) : all
  const faces = shown.map((n) => n.trim().charAt(0).toUpperCase())
  if (all.length > FACES) faces.push(`+${all.length - shown.length}`)
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
      <div aria-hidden="true" className="flex pl-2">
        {faces.map((f, i) => (
          <span
            key={i}
            className="-ml-2 grid size-9 place-items-center rounded-full border-2 border-card bg-gather-accent text-body-sm font-bold text-white"
          >
            {f}
          </span>
        ))}
      </div>
      <span className="text-body-lg font-semibold">
        You and {names.length === 1 ? names[0] : `${names.length} others`} signing
      </span>
    </div>
  )
}

/** Name + one contact. The caller owns the draft, so a step can add what was typed but not added. */
export function PersonForm({
  draft,
  onDraft,
  onAdd,
  error,
  busy = false,
  label,
}: {
  draft: Person
  onDraft: (next: Person) => void
  onAdd: () => void
  error: string | null
  busy?: boolean
  label: string
}) {
  const errorId = useId()
  return (
    // Not a <form>: used before the page is interactive, one would submit natively and reload.
    <div
      className="flex flex-col gap-2"
      onKeyDown={(e) => {
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement && !e.nativeEvent.isComposing && !busy) onAdd()
      }}
    >
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Name"
          placeholder="Name"
          maxLength={255}
          value={draft.name}
          onChange={(e) => onDraft({ ...draft, name: e.target.value })}
          className={cn(flow.input, 'w-28 grow basis-28')}
        />
        <input
          aria-label="Email or WhatsApp number"
          placeholder="Email or WhatsApp number"
          maxLength={255}
          value={draft.contact}
          onChange={(e) => onDraft({ ...draft, contact: e.target.value })}
          aria-invalid={!!error}
          aria-describedby={error ? errorId : undefined}
          className={cn(flow.input, 'w-52 grow-[2] basis-52')}
        />
        <button type="button" onClick={onAdd} disabled={busy} className={flow.outline}>
          {busy && <Spinner size="sm" />}
          {label}
        </button>
      </div>
      {error && (
        <p id={errorId} role="alert" className={flow.error}>
          {error}
        </p>
      )}
    </div>
  )
}

const ACCENT_NAMES: Record<(typeof COVER_ACCENTS)[number], string> = {
  '#c2553a': 'Coral',
  '#c98a2b': 'Amber',
  '#d0607e': 'Pink',
  '#2f7f86': 'Teal',
  '#3d6b4f': 'Green',
  '#5a4fa0': 'Violet',
  '#1e1a17': 'Ink',
}

/** Pattern, colour, font and photo, right under the nod they change. */
export function NodDesigner({
  options,
  choice,
  onChange,
}: {
  options: CoverOptions
  choice: CoverChoice
  onChange: (next: Partial<CoverChoice>) => void
}) {
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fontsOpen, setFontsOpen] = useState(false)
  const design = options.designs.find((d) => d.id === choice.designId)
  const accent = choice.accent ?? design?.accent ?? null
  const font = options.fonts.find((f) => f.id === choice.fontId) ?? null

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

  return (
    <section aria-label="Design the nod" className="flex w-full max-w-[560px] flex-col gap-3.5">
      <div className="flex flex-wrap items-center gap-2">
        {options.designs.map((d) => {
          const on = !choice.photoUrl && d.id === choice.designId
          return (
            <button
              key={d.id}
              type="button"
              aria-label={d.name}
              title={d.name}
              aria-pressed={on}
              onClick={() => onChange({ designId: d.id, photoUrl: null })}
              className={cn('size-11 cursor-pointer rounded-xl p-0.5', on ? 'ring-3 ring-gather-ink' : 'ring-1 ring-gather-seat-dim')}
            >
              <DesignSwatch design={d} accent={choice.accent} className="size-10 rounded-[10px]" />
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex">
          {COVER_ACCENTS.map((hex) => {
            const on = hex === accent
            return (
              <button
                key={hex}
                type="button"
                aria-label={ACCENT_NAMES[hex]}
                aria-pressed={on}
                // Tapping the picked colour again goes back to the design's own.
                onClick={() => onChange({ accent: choice.accent === hex ? null : hex })}
                className="grid h-11 w-9 cursor-pointer place-items-center"
              >
                <span
                  className={cn('size-6.5 rounded-full', on && 'ring-2 ring-gather-ink ring-offset-2 ring-offset-card')}
                  style={{ backgroundColor: hex }}
                />
              </button>
            )
          })}
        </div>
        <div className="flex gap-2">
          <Popover open={fontsOpen} onOpenChange={setFontsOpen}>
            <PopoverTrigger
              render={
                <button
                  type="button"
                  aria-label={`Font: ${font?.familyName ?? 'Default'}`}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-muted-foreground/70 bg-card px-3 text-body-lg"
                >
                  <span className="max-w-24 truncate" style={font ? { fontFamily: fontStack(font) } : undefined}>
                    {font?.familyName ?? 'Default'}
                  </span>
                  <ChevronDown aria-hidden="true" className="size-4" />
                </button>
              }
            />
            <PopoverContent align="end" sideOffset={8} aria-label="Font" className="w-60 rounded-2xl p-1.5">
              <FontMenu
                fonts={options.fonts}
                selectedId={choice.fontId}
                onSelect={(fontId) => {
                  onChange({ fontId })
                  setFontsOpen(false)
                }}
              />
            </PopoverContent>
          </Popover>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border-[1.5px] border-dashed border-muted-foreground/70 px-3.5 text-body-lg font-semibold has-focus-visible:ring-2 has-focus-visible:ring-ring">
            {uploading ? <Spinner size="sm" /> : <ImagePlus aria-hidden="true" className="size-4.5" />}
            Photo
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handlePhoto}
              disabled={uploading}
              className="sr-only"
            />
          </label>
        </div>
      </div>
      {error && (
        <p role="alert" className={flow.error}>
          {error}
        </p>
      )}
    </section>
  )
}

/** Mounted only while open, so the twelve faces load when someone looks at them. */
function FontMenu({
  fonts,
  selectedId,
  onSelect,
}: {
  fonts: CoverFont[]
  selectedId: string | null
  onSelect: (id: string | null) => void
}) {
  useLoadFonts(fonts)
  return (
    <div className="flex max-h-60 flex-col overflow-y-auto">
      {[null, ...fonts].map((f) => {
        const on = (f?.id ?? null) === selectedId
        return (
          <button
            key={f?.id ?? 'default'}
            type="button"
            aria-pressed={on}
            onClick={() => onSelect(f?.id ?? null)}
            className={cn('min-h-11 shrink-0 cursor-pointer rounded-lg px-3 text-left text-body-lg text-foreground', on ? 'bg-secondary' : 'hover:bg-muted')}
            style={f ? { fontFamily: fontStack(f) } : undefined}
          >
            {f?.familyName ?? 'Default'}
          </button>
        )
      })}
    </div>
  )
}
