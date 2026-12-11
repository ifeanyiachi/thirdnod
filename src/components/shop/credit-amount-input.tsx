import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn, formatPrice } from '@/lib/utils'

const PRESET_AMOUNTS = [1000, 2000, 5000, 10000, 25000, 50000]

type CreditAmountInputProps = {
  maxAmount?: number
  currencyCode: string
  value: number | null
  onChange: (amount: number | null) => void
}

export function CreditAmountInput({
  maxAmount,
  currencyCode,
  value,
  onChange,
}: CreditAmountInputProps) {
  const [customInput, setCustomInput] = useState('')
  const [isCustom, setIsCustom] = useState(false)

  const filteredPresets = maxAmount
    ? PRESET_AMOUNTS.filter((a) => a <= maxAmount)
    : PRESET_AMOUNTS

  const handlePreset = (amount: number) => {
    setIsCustom(false)
    setCustomInput('')
    onChange(amount)
  }

  const handleCustomChange = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '')
    setCustomInput(cleaned)
    const num = Number(cleaned)
    if (num > 0 && (!maxAmount || num <= maxAmount)) {
      onChange(num)
    } else {
      onChange(null)
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Label variant="overline">
        Select amount
      </Label>
      <div className="flex flex-wrap gap-2">
        {filteredPresets.map((amount) => (
          <button
            key={amount}
            type="button"
            onClick={() => handlePreset(amount)}
            className={cn(
              'rounded-lg border px-3 py-2 text-body transition-colors',
              !isCustom && value === amount
                ? 'border-foreground bg-foreground/5 font-medium'
                : 'border-border hover:border-foreground/30',
            )}
          >
            {formatPrice(amount.toString(), currencyCode)}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setIsCustom(true)
            onChange(null)
          }}
          className={cn(
            'rounded-lg border px-3 py-2 text-body transition-colors',
            isCustom
              ? 'border-foreground bg-foreground/5 font-medium'
              : 'border-border hover:border-foreground/30',
          )}
        >
          Custom
        </button>
      </div>

      {isCustom && (
        <div className="flex flex-col gap-1.5">
          <Input
            type="text"
            inputMode="numeric"
            placeholder="Enter amount"
            value={customInput}
            onChange={(e) => handleCustomChange(e.target.value)}
            className="max-w-48"
          />
          {maxAmount && (
            <p className="text-caption text-muted-foreground">
              Maximum: {formatPrice(maxAmount.toString(), currencyCode)}
            </p>
          )}
          {customInput && Number(customInput) > 0 && maxAmount && Number(customInput) > maxAmount && (
            <p className="text-caption text-destructive-strong">
              Amount exceeds maximum of {formatPrice(maxAmount.toString(), currencyCode)}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
