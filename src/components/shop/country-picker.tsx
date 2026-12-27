import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { Button } from '@/components/ui/app-button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
    <Dialog open={true} onOpenChange={() => {}}>
      <DialogContent className="max-w-sm p-6">
        <DialogHeader className="flex flex-col items-center text-center">
          <MapPin className="size-8 text-muted-foreground/50" />
          <DialogTitle>Where are you?</DialogTitle>
          <DialogDescription className="text-caption">
            This determines which gifts and currency you&apos;ll see
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 flex max-h-[280px] flex-col gap-1.5 overflow-y-auto">
          {COUNTRY_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              onClick={() => setSelected(opt.code)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-left text-body transition-colors',
                selected === opt.code
                  ? 'bg-brand/10 font-medium text-brand-strong'
                  : 'text-foreground hover:bg-muted',
              )}
            >
              <span className="text-body-lg">{countryFlag(opt.code)}</span>
              <span>{opt.name}</span>
              {opt.code === detectedCountryCode && (
                <span className="ml-auto text-caption text-muted-foreground">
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
      </DialogContent>
    </Dialog>
  )
}

function countryFlag(code: string): string {
  const offset = 0x1f1e6
  const a = code.charCodeAt(0) - 65 + offset
  const b = code.charCodeAt(1) - 65 + offset
  return String.fromCodePoint(a, b)
}
