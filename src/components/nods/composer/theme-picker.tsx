import { useState } from 'react'
import { ArrowLeft, Check, SlidersHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'
import { fontStack } from '@/lib/hooks/use-load-fonts'
import { cardBackgroundStyle, cardPaperStyle } from '@/components/nods/card-styles'
import { paperInk } from '@/components/pinboard/design'
import type { Background, Swatch, AppFont } from '@/components/nods/nod-editor.types'

export type CardTheme = {
  background: Background | null
  swatch: Swatch | null
  font: AppFont | null
}

export function sameTheme(a: CardTheme, b: CardTheme) {
  return (
    a.background?.id === b.background?.id &&
    a.swatch?.id === b.swatch?.id &&
    a.font?.id === b.font?.id
  )
}

/** A theme the sender can tap: an admin preset, or one they customized. */
export type ThemeOption = { id: string; name: string; theme: CardTheme }

/**
 * The themes to choose from. Customized themes stay in the list when another
 * is picked, so the sender can go back and forth. Customize opens
 * `ThemeCustomizer`, starting from the selected theme.
 */
export function ThemeList({
  options,
  activeId,
  onSelect,
  onCustomize,
}: {
  options: ThemeOption[]
  activeId: string
  onSelect: (option: ThemeOption) => void
  onCustomize: () => void
}) {
  return (
    <div className="space-y-3">
      <div role="group" aria-label="Themes" className="grid grid-cols-3 gap-3">
        {options.map((option) => {
          const { background, swatch, font } = option.theme
          const selected = option.id === activeId
          return (
            <button
              key={option.id}
              type="button"
              onClick={() => onSelect(option)}
              aria-pressed={selected}
              className="flex min-w-0 flex-col items-center gap-1.5 text-caption text-foreground"
            >
              <span
                className={cn(
                  'relative block w-full rounded-lg p-2 ring-offset-2 ring-offset-background transition-shadow',
                  selected ? 'ring-2 ring-brand' : 'ring-1 ring-border hover:ring-foreground/30',
                )}
                style={cardBackgroundStyle(
                  background && { colorHex: background.colorHex, fileUrl: background.thumbnailUrl ?? background.fileUrl },
                )}
              >
                <span
                  className={cn('flex h-11 items-center justify-center rounded text-body-lg', !swatch && 'bg-paper')}
                  style={{ ...cardPaperStyle(swatch, font), color: paperInk(swatch).ink }}
                >
                  Aa
                </span>
                {selected && (
                  <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full bg-brand">
                    <Check className="size-2.5 text-white" />
                  </span>
                )}
              </span>
              <span className={cn('w-full truncate text-center', selected && 'font-semibold')}>{option.name}</span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={onCustomize}
        className="flex h-11 w-full items-center gap-2.5 rounded-xl border border-border bg-white px-3 text-left text-body font-medium text-foreground transition-colors hover:bg-muted"
      >
        <SlidersHorizontal className="size-4 text-brand" />
        Customize
      </button>
    </div>
  )
}

/** Options shown before "Show all": two rows. */
const COLLAPSED_COUNT = 8

/**
 * Choose the background, paper and font. Every choice applies to the card
 * straight away. A group with nothing to choose from is left out.
 */
export function ThemeCustomizer({
  backgrounds,
  swatches,
  fonts,
  theme,
  defaultTheme,
  onChange,
  onBack,
}: {
  backgrounds: Background[]
  swatches: Swatch[]
  fonts: AppFont[]
  theme: CardTheme
  defaultTheme: CardTheme
  onChange: (update: Partial<CardTheme>) => void
  onBack: () => void
}) {
  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="flex h-9 items-center gap-1.5 text-body font-medium text-foreground hover:text-brand-strong"
      >
        <ArrowLeft className="size-4" />
        All themes
      </button>
      <OptionGroup
        label="Background"
        options={backgrounds}
        selected={theme.background}
        hasDefault={!!defaultTheme.background}
        onSelect={(background) => onChange({ background })}
        tileStyle={(bg) =>
          cardBackgroundStyle(bg && { colorHex: bg.colorHex, fileUrl: bg.thumbnailUrl ?? bg.fileUrl })
        }
      />
      <OptionGroup
        label="Paper"
        options={swatches}
        selected={theme.swatch}
        hasDefault={!!defaultTheme.swatch}
        onSelect={(swatch) => onChange({ swatch })}
        tileStyle={(swatch) => (swatch ? cardPaperStyle(swatch, null) : { backgroundColor: 'var(--paper)' })}
      />
      <OptionGroup
        label="Font"
        options={fonts}
        selected={theme.font}
        hasDefault={!!defaultTheme.font}
        onSelect={(font) => onChange({ font })}
        tileStyle={(font) => (font ? { fontFamily: fontStack(font) } : {})}
        sample="Aa"
      />
    </div>
  )
}

export function OptionGroup<T extends { id: string; name: string }>({
  label,
  options,
  selected,
  hasDefault,
  onSelect,
  tileStyle,
  sample,
}: {
  label: string
  options: T[]
  selected: T | null
  /** The admin default is one of the options; otherwise a "Default" tile stands for "none". */
  hasDefault: boolean
  onSelect: (option: T | null) => void
  tileStyle: (option: T | null) => React.CSSProperties
  /** Text shown on each tile. */
  sample?: string
}) {
  const all: (T | null)[] = hasDefault ? options : [null, ...options]
  const [expanded, setExpanded] = useState(
    () => all.findIndex((o) => (o?.id ?? null) === (selected?.id ?? null)) >= COLLAPSED_COUNT,
  )
  if (options.length === 0) return null

  const shown = expanded ? all : all.slice(0, COLLAPSED_COUNT)

  return (
    <div role="group" aria-label={label}>
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-caption font-medium text-foreground">
          {label}<span className="ml-1.5 font-normal text-muted-foreground">{selected?.name ?? 'Default'}</span>
        </p>
        {all.length > COLLAPSED_COUNT && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="shrink-0 text-caption font-medium text-brand-strong hover:underline"
          >
            {expanded ? 'Show fewer' : `Show all ${all.length}`}
          </button>
        )}
      </div>
      <div className="mt-2.5 grid grid-cols-4 gap-2.5">
        {shown.map((option) => {
          const isSelected = (option?.id ?? null) === (selected?.id ?? null)
          const name = option?.name ?? 'Default'
          return (
            <button
              key={option?.id ?? 'default'}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${label}: ${name}`}
              title={name}
              onClick={() => onSelect(option)}
              className={cn(
                'relative flex h-12 items-center justify-center rounded-lg bg-white text-title-sm font-normal text-foreground ring-offset-2 ring-offset-background transition-shadow',
                isSelected ? 'ring-2 ring-brand' : 'ring-1 ring-border hover:ring-foreground/30',
              )}
              style={tileStyle(option)}
            >
              {sample}
              {isSelected && (
                <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full bg-brand">
                  <Check className="size-2.5 text-white" />
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
