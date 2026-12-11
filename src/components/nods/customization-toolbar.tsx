import { useState } from 'react'
import { Lock } from 'lucide-react'
import { FALLBACK_BG_COLOR } from '@/lib/constants'
import { AssetCategoryGrid } from './asset-category-grid'
import { SwatchGrid } from './swatch-grid'
import { FontPicker } from './font-picker'
import { ToolbarButton } from './toolbar-button'
import type { Background, Swatch, AppFont, AssetCategory } from './nod-editor.types'

export interface CustomizationToolbarProps {
  backgrounds: Background[]
  swatches: Swatch[]
  fonts: AppFont[]
  selectedBg: Background | null
  selectedSwatch: Swatch | null
  selectedFont: AppFont | null
  onBgChange: (bg: Background) => void
  onSwatchChange: (swatch: Swatch) => void
  onFontChange: (font: AppFont | null) => void
  themeLocked?: boolean
}

export function CustomizationToolbar({
  backgrounds,
  swatches,
  fonts,
  selectedBg,
  selectedSwatch,
  selectedFont,
  onBgChange,
  onSwatchChange,
  onFontChange,
  themeLocked,
}: CustomizationToolbarProps) {
  const [bgDropdownOpen, setBgDropdownOpen] = useState(false)
  const [swatchDropdownOpen, setSwatchDropdownOpen] = useState(false)
  const [fontMenuOpen, setFontMenuOpen] = useState(false)
  const [bgCategory, setBgCategory] = useState<AssetCategory>('solid_color')

  if (themeLocked) {
    return (
      <div className="flex items-center gap-1.5 p-3">
        <div className="flex items-center gap-1.5 rounded-full border border-white/40 bg-white/80 px-3 py-1.5 text-caption font-medium text-foreground/60 shadow-sm backdrop-blur-sm">
          <Lock className="size-3" />
          Theme set by organizer
        </div>
      </div>
    )
  }

  return (
    <div className="mb-0 flex items-center gap-2 p-3">
      <div className="flex items-center gap-1 rounded-full border border-white/40 bg-white/90 px-1.5 py-1 shadow-sm backdrop-blur-sm">
        <ToolbarButton
          label="Background"
          icon={
            selectedBg?.fileUrl ? (
              <img src={selectedBg.fileUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="block h-full w-full" style={{ backgroundColor: selectedBg?.colorHex ?? FALLBACK_BG_COLOR }} />
            )
          }
          open={bgDropdownOpen}
          onToggle={() => {
            setBgDropdownOpen((o) => !o)
            setSwatchDropdownOpen(false)
            setFontMenuOpen(false)
          }}
          onClose={() => setBgDropdownOpen(false)}
          renderDropdown={() => (
            <AssetCategoryGrid
              category={bgCategory}
              onCategoryChange={setBgCategory}
              items={backgrounds.filter((b) => b.type === bgCategory)}
              selectedId={selectedBg?.id ?? null}
              onSelect={(bg) => {
                onBgChange(bg as Background)
                setBgDropdownOpen(false)
              }}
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
        />

        <div className="h-4 w-px bg-foreground/10" />

        <ToolbarButton
          label="Paper"
          icon={
            selectedSwatch?.previewUrl ? (
              <img src={selectedSwatch.previewUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <span className="block h-full w-full bg-gradient-to-br from-amber-100 to-orange-100" />
            )
          }
          open={swatchDropdownOpen}
          onToggle={() => {
            setSwatchDropdownOpen((o) => !o)
            setBgDropdownOpen(false)
            setFontMenuOpen(false)
          }}
          onClose={() => setSwatchDropdownOpen(false)}
          renderDropdown={() => (
            <SwatchGrid
              swatches={swatches}
              selectedId={selectedSwatch?.id ?? null}
              onSelect={(sw) => {
                onSwatchChange(sw)
                setSwatchDropdownOpen(false)
              }}
            />
          )}
        />

        <div className="h-4 w-px bg-foreground/10" />

        <FontPicker
          fonts={fonts}
          selectedFont={selectedFont}
          open={fontMenuOpen}
          onToggle={() => {
            setFontMenuOpen((o) => !o)
            setBgDropdownOpen(false)
            setSwatchDropdownOpen(false)
          }}
          onSelect={onFontChange}
          onClose={() => setFontMenuOpen(false)}
        />
      </div>
    </div>
  )
}
