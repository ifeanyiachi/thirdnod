import { useId, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { createSelfDeposit } from '@/lib/store-credit.functions'
import { cn, formatPrice } from '@/lib/utils'

type DepositProduct = {
  id: string
  name: string
  basePrice: string
  isCustomAmount: boolean | null
  customAmountMax: string | null
  imageUrl: string | null
}

export function DepositPanel({
  products,
  balance,
}: {
  products: DepositProduct[]
  balance: number
}) {
  const navigate = useNavigate()
  const inputId = useId()
  const hintId = useId()
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)
  const [customAmount, setCustomAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fixedProducts = products.filter((p) => !p.isCustomAmount)
  const customProduct = products.find((p) => p.isCustomAmount)
  const selectedProduct = products.find((p) => p.id === selectedProductId)
  const isCustom = !!selectedProduct?.isCustomAmount

  const customMax = customProduct?.customAmountMax
    ? Number(customProduct.customAmountMax)
    : null
  const customValue = Number(customAmount) || 0
  const overMax = isCustom && customMax != null && customValue > customMax

  const amount = selectedProduct
    ? isCustom
      ? customValue
      : Number(selectedProduct.basePrice)
    : 0

  const canDeposit = !!selectedProduct && amount > 0 && !overMax

  const handleDeposit = async () => {
    if (!selectedProductId) return
    setLoading(true)
    setError(null)

    try {
      const result = await createSelfDeposit({
        data: {
          productId: selectedProductId,
          customAmount: isCustom ? customValue : undefined,
        },
      })
      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl
      } else {
        navigate({
          to: '/shop/order/$orderId',
          params: { orderId: result.orderId },
        })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create deposit')
    } finally {
      setLoading(false)
    }
  }

  if (products.length === 0) {
    return (
      <p className="py-6 text-center text-body text-muted-foreground">
        No deposit options available. Please check back later.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3.5">
      {fixedProducts.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {fixedProducts.map((product) => {
            const selected = selectedProductId === product.id
            return (
              <button
                key={product.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setSelectedProductId(product.id)
                  setCustomAmount('')
                }}
                className={cn(
                  'h-14 rounded-xl border text-body-lg font-bold transition-colors',
                  selected
                    ? 'border-brand bg-accent text-brand-strong'
                    : 'border-border bg-background text-foreground hover:border-brand/40',
                )}
              >
                {formatPrice(product.basePrice, 'NGN')}
              </button>
            )
          })}
        </div>
      )}

      {customProduct && (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={inputId}
            className="text-caption font-medium text-muted-foreground"
          >
            {fixedProducts.length > 0 ? 'Or enter an amount' : 'Enter an amount'}
          </label>
          <div
            className={cn(
              'flex h-12 items-center gap-1.5 rounded-[10px] border bg-card px-3.5 transition-colors focus-within:border-brand',
              overMax ? 'border-destructive' : 'border-border',
            )}
          >
            <span className="text-title-sm font-semibold text-muted-foreground">₦</span>
            <input
              id={inputId}
              type="text"
              inputMode="numeric"
              placeholder="0"
              value={customAmount ? Number(customAmount).toLocaleString('en-NG') : ''}
              onChange={(e) => {
                setCustomAmount(e.target.value.replace(/\D/g, ''))
                setSelectedProductId(customProduct.id)
              }}
              onFocus={() => setSelectedProductId(customProduct.id)}
              aria-invalid={overMax || undefined}
              aria-describedby={customMax != null ? hintId : undefined}
              className="min-w-0 flex-1 bg-transparent text-title font-bold text-foreground outline-none placeholder:text-muted-foreground/50"
            />
          </div>
          {customMax != null && (
            <p
              id={hintId}
              className={cn(
                'text-caption',
                overMax ? 'text-destructive' : 'text-muted-foreground',
              )}
            >
              {overMax
                ? `The most you can add at once is ${formatPrice(customMax, 'NGN')}`
                : `Max ${formatPrice(customMax, 'NGN')} per deposit`}
            </p>
          )}
        </div>
      )}

      <div className="flex items-center justify-between border-t border-dashed border-border pt-3 text-body">
        <span className="text-muted-foreground">Balance after</span>
        <span className="font-bold text-foreground">
          {formatPrice(balance + amount, 'NGN')}
        </span>
      </div>

      {error && <p className="text-caption text-destructive">{error}</p>}

      <Button
        variant="brand"
        size="lg"
        className="h-12 w-full rounded-xl text-body-lg font-semibold"
        disabled={!canDeposit || loading}
        onClick={handleDeposit}
      >
        {loading ? (
          <>
            <Spinner size="sm" />
            Processing...
          </>
        ) : canDeposit ? (
          `Add ${formatPrice(amount, 'NGN')}`
        ) : (
          'Add money'
        )}
      </Button>
      <p className="-mt-1 flex items-center justify-center gap-1.5 text-caption text-muted-foreground">
        <Lock className="size-3" />
        Paid on a secure checkout page
      </p>
    </div>
  )
}
