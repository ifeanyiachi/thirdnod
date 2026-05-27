import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { COUNTRY_OPTIONS } from '@/lib/country'
import { cn } from '@/lib/utils'

export function CountryPicker({
  detectedCountryCode,
  onConfirm,
}: {
  detectedCountryCode: string | null
  onConfirm: (code: string) => void
}) {
  const defaultCode =
    COUNTRY_OPTIONS.find((c) => c.code === detectedCountryCode)?.code ??
    COUNTRY_OPTIONS[0].code
  const [selected, setSelected] = useState(defaultCode)

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/80 backdrop-blur-sm">
      <div className="mx-4 w-full max-w-sm rounded-2xl border border-border bg-white p-6 shadow-lg">
        <div className="flex flex-col items-center gap-1 text-center">
          <MapPin className="size-8 text-muted-foreground/50" />
          <h3 className="text-lg font-bold">Where are you?</h3>
          <p className="text-xs text-muted-foreground">
            This determines which gifts and currency you&apos;ll see
          </p>
        </div>

        <div className="mt-5 flex max-h-[280px] flex-col gap-1.5 overflow-y-auto">
          {COUNTRY_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => setSelected(opt.code)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors',
                selected === opt.code
                  ? 'bg-[oklch(0.61_0.17_25)]/10 font-medium text-[oklch(0.61_0.17_25)]'
                  : 'text-foreground hover:bg-muted',
              )}
            >
              <span className="text-base">{countryFlag(opt.code)}</span>
              <span>{opt.name}</span>
              {opt.code === detectedCountryCode && (
                <span className="ml-auto text-xs text-muted-foreground">
                  Detected
                </span>
              )}
            </button>
          ))}
        </div>

        <Button
          variant="brand"
          className="mt-5 w-full"
          onClick={() => onConfirm(selected)}
        >
          Confirm
        </Button>
      </div>
    </div>
  )
}

function countryFlag(code: string): string {
  const offset = 0x1f1e6
  const a = code.charCodeAt(0) - 65 + offset
  const b = code.charCodeAt(1) - 65 + offset
  return String.fromCodePoint(a, b)
}
