import { Wallet } from 'lucide-react'
import { formatPrice } from '@/lib/utils'

type CreditToggleProps = {
  walletBalance: number
  orderTotal: number
  currencyCode: string
  enabled: boolean
  onToggle: (enabled: boolean) => void
}

export function CreditToggle({
  walletBalance,
  orderTotal,
  currencyCode,
  enabled,
  onToggle,
}: CreditToggleProps) {
  if (walletBalance <= 0) return null

  const creditToApply = Math.min(walletBalance, orderTotal)
  const remaining = orderTotal - creditToApply

  return (
    <section className="rounded-xl border border-border bg-card p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Wallet className="size-4" />
        Store Credit
      </div>

      <div className="mt-3">
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-border p-3 transition-colors hover:border-brand/40 has-[:checked]:border-brand has-[:checked]:bg-brand/5">
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => onToggle(e.target.checked)}
              className="size-4 accent-brand"
            />
            <div>
              <p className="text-sm font-medium text-foreground">
                Apply store credit
              </p>
              <p className="text-xs text-muted-foreground">
                Available: {formatPrice(walletBalance, currencyCode)}
              </p>
            </div>
          </div>
          {enabled && (
            <span className="text-sm font-semibold text-green-600">
              -{formatPrice(creditToApply, currencyCode)}
            </span>
          )}
        </label>

        {enabled && remaining <= 0 && (
          <p className="mt-2 text-xs text-green-600">
            Store credit covers the full order — no card payment needed.
          </p>
        )}
      </div>
    </section>
  )
}
