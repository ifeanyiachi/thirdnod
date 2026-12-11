import { useState } from 'react'
import { ArrowLeft, Check, SlidersHorizontal } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { AssetCategoryGrid } from '@/components/nods/asset-category-grid'
import { SwatchGrid } from '@/components/nods/swatch-grid'
import { FontList } from '@/components/nods/font-picker'
import { cardBackgroundStyle, cardPaperStyle } from '@/components/nods/card-styles'
import type { Background, Swatch, AppFont, AssetCategory } from '@/components/nods/nod-editor.types'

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

type CustomizeTab = 'background' | 'paper' | 'font'

const CUSTOMIZE_TABS: { value: CustomizeTab; label: string }[] = [
  { value: 'background', label: 'Background' },
  { value: 'paper', label: 'Paper' },
  { value: 'font', label: 'Font' },
]

/**
 * Pick the card's look: the "Default" preset (the admin defaults) or
 * Customize, with Background, Paper and Font tabs. Every choice applies to
 * the card straight away.
 */
export function ThemePicker({
  backgrounds,
  swatches,
  fonts,
  theme,
  defaultTheme,
  onChange,
  onDone,
}: {
  backgrounds: Background[]
  swatches: Swatch[]
  fonts: AppFont[]
  theme: CardTheme
  defaultTheme: CardTheme
  onChange: (update: Partial<CardTheme>) => void
  /** Called by Done; the sheet closes, the panel goes back to Themes. */
  onDone?: () => void
}) {
  const [view, setView] = useState<'themes' | 'customize'>('themes')
  const [tab, setTab] = useState<CustomizeTab>('background')
  const [bgCategory, setBgCategory] = useState<AssetCategory>(
    () => (theme.background?.type as AssetCategory | undefined) ?? 'solid_color',
  )
  const isDefault = sameTheme(theme, defaultTheme)

  if (view === 'themes') {
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-3 gap-3">
          <ThemeTile
            label="Default"
            theme={defaultTheme}
            selected={isDefault}
            onSelect={() => onChange(defaultTheme)}
          />
          {!isDefault && <ThemeTile label="Custom" theme={theme} selected onSelect={() => setView('customize')} />}
        </div>
        <button
          type="button"
          onClick={() => setView('customize')}
          className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-white px-3 py-2.5 text-left text-body font-medium text-foreground transition-colors hover:bg-muted"
        >
          <SlidersHorizontal className="size-4 text-muted-foreground" />
          Customize
          <span className="ml-auto text-caption font-normal text-muted-foreground">Background, paper, font</span>
        </button>
      </div>
    )
  }

  return (
    <div className="flex min-h-0 flex-col gap-3">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setView('themes')}
          className="flex items-center gap-1 text-body text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Themes
        </button>
        <span className="text-body font-semibold text-foreground">Customize</span>
      </div>

      <div role="tablist" aria-label="Customize" className="flex rounded-full bg-muted p-1">
        {CUSTOMIZE_TABS.map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            id={`theme-tab-${t.value}`}
            aria-selected={tab === t.value}
            aria-controls="theme-tabpanel"
            onClick={() => setTab(t.value)}
            className={cn(
              'h-8 flex-1 rounded-full text-caption font-medium transition-colors',
              tab === t.value ? 'bg-white text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="theme-tabpanel"
        aria-labelledby={`theme-tab-${tab}`}
        className="-mx-4 min-h-0 overflow-y-auto"
      >
        {tab === 'background' && (
          <AssetCategoryGrid
            category={bgCategory}
            onCategoryChange={setBgCategory}
            items={backgrounds.filter((b) => b.type === bgCategory)}
            selectedId={theme.background?.id ?? null}
            onSelect={(bg) => onChange({ background: bg as Background })}
            renderItem={(bg) =>
              (bg as Background).colorHex ? (
                <span className="block h-full w-full rounded-full" style={{ backgroundColor: (bg as Background).colorHex! }} />
              ) : (
                <img src={(bg as Background).fileUrl ?? ''} alt={(bg as Background).name} className="h-full w-full rounded-lg object-cover" />
              )
            }
            isCircle={(bg) => !!(bg as Background).colorHex}
          />
        )}
        {tab === 'paper' && (
          <SwatchGrid
            swatches={swatches}
            selectedId={theme.swatch?.id ?? null}
            onSelect={(swatch) => onChange({ swatch })}
          />
        )}
        {tab === 'font' && (
          <div className="p-4">
            <FontList fonts={fonts} selectedFont={theme.font} onSelect={(font) => onChange({ font })} />
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <Button
          variant="outline"
          className="h-10 flex-1 rounded-full"
          disabled={isDefault}
          onClick={() => onChange(defaultTheme)}
        >
          Reset
        </Button>
        <Button
          variant="brand"
          className="h-10 flex-1 rounded-full"
          onClick={() => {
            setView('themes')
            onDone?.()
          }}
        >
          Done
        </Button>
      </div>
    </div>
  )
}

function ThemeTile({
  label,
  theme,
  selected,
  onSelect,
}: {
  label: string
  theme: CardTheme
  selected: boolean
  onSelect: () => void
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="flex flex-col items-center gap-1.5 text-caption text-foreground"
    >
      <span
        className={cn(
          'relative block w-full rounded-lg p-1.5 ring-offset-2 transition-shadow',
          selected ? 'ring-2 ring-brand' : 'ring-1 ring-border hover:ring-foreground/30',
        )}
        style={cardBackgroundStyle(theme.background)}
      >
        <span
          className={cn('flex h-10 items-center justify-center rounded text-body', !theme.swatch && 'bg-paper')}
          style={cardPaperStyle(theme.swatch, theme.font)}
        >
          Aa
        </span>
        {selected && (
          <span className="absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full bg-brand">
            <Check className="size-2.5 text-white" />
          </span>
        )}
      </span>
      <span className={cn(selected && 'font-semibold')}>{label}</span>
    </button>
  )
}
