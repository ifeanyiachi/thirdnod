import { Mic } from 'lucide-react'
import { FALLBACK_BG_COLOR } from '@/lib/constants'
import { MeditationIllustration } from './illustrations'
import { CustomizationToolbar } from './customization-toolbar'
import { cn } from '@/lib/utils'
import type { Background, Swatch, AppFont } from './nod-editor.types'

export interface CardPreviewProps {
  message: string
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
  audioUrl?: string | null
  audioDuration?: number | null
  hasAudioBlob?: boolean
  emptyIllustration?: boolean
}

export function CardPreview({
  message,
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
  audioUrl,
  audioDuration,
  hasAudioBlob,
  emptyIllustration = false,
}: CardPreviewProps) {
  const bgStyle: React.CSSProperties = selectedBg
    ? selectedBg.colorHex
      ? { backgroundColor: selectedBg.colorHex }
      : { backgroundImage: `url(${selectedBg.fileUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
    : { backgroundColor: FALLBACK_BG_COLOR }

  const hasAudio = hasAudioBlob || audioUrl

  return (
    <div
      className="flex h-full w-full max-w-2xl flex-col overflow-y-auto rounded-2xl transition-colors duration-300"
      style={bgStyle}
    >
      <CustomizationToolbar
        backgrounds={backgrounds}
        swatches={swatches}
        fonts={fonts}
        selectedBg={selectedBg}
        selectedSwatch={selectedSwatch}
        selectedFont={selectedFont}
        onBgChange={onBgChange}
        onSwatchChange={onSwatchChange}
        onFontChange={onFontChange}
        themeLocked={themeLocked}
      />

      <div className="flex flex-1 items-center justify-center px-6 pb-8 pt-2">
        <div
          className={cn(
            'grid w-full max-w-[280px] overflow-hidden rounded-2xl shadow-[0_4px_24px_rgba(0,0,0,0.08),0_1.5px_6px_rgba(0,0,0,0.04)] md:max-w-[320px] xl:max-w-[360px]',
            !selectedSwatch && 'bg-[#f7f5f2]',
          )}
          style={{
            ...(selectedFont ? { fontFamily: selectedFont.familyName } : {}),
            ...(selectedSwatch?.previewUrl
              ? { backgroundImage: `url(${selectedSwatch.previewUrl})`, backgroundSize: 'cover', backgroundPosition: 'center' }
              : {}),
          }}
        >
          <div className="col-start-1 row-start-1 aspect-[3/4]" aria-hidden="true" />
          <div className={cn(
            'col-start-1 row-start-1 flex flex-col p-8 md:p-10',
            !message.trim() && 'items-center justify-center',
          )}>
            {message.trim() ? (
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
                {message}
              </p>
            ) : emptyIllustration ? (
              <>
                <MeditationIllustration />
                <p className="mt-6 text-sm text-muted-foreground/60">
                  Add a message to display...
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground/60">
                Write a message to preview...
              </p>
            )}

            {hasAudio && (
              <div className="mt-auto flex items-center gap-2 self-start rounded-full bg-white/80 px-3 py-1.5 pt-4 shadow-sm backdrop-blur-sm">
                <Mic className="size-3.5 text-brand" />
                <span className="text-xs text-foreground/70">
                  Voice message
                  {audioDuration ? ` (${Math.floor(audioDuration / 60)}:${(audioDuration % 60).toString().padStart(2, '0')})` : ''}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
