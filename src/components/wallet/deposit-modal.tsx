import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  ArrowRight,
  CreditCard,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { createSelfDeposit } from '@/lib/store-credit.functions'
import { formatPrice } from '@/lib/utils'

type DepositProduct = {
  id: string
  name: string
  basePrice: string
  isCustomAmount: boolean | null
  customAmountMax: string | null
  imageUrl: string | null
}

export function DepositModal({
  open,
  onClose,
  products,
}: {
  open: boolean
  onClose: () => void
  products: DepositProduct[]
}) {
  const navigate = useNavigate()
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)
  const [customAmount, setCustomAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const selectedProduct = products.find((p) => p.id === selectedProductId)
  const isCustom = selectedProduct?.isCustomAmount

  const fixedProducts = products.filter((p) => !p.isCustomAmount)
  const customProduct = products.find((p) => p.isCustomAmount)

  const handleDeposit = async () => {
    if (!selectedProductId) return
    setLoading(true)
    setError(null)

    try {
      const result = await createSelfDeposit({
        data: {
          productId: selectedProductId,
          customAmount: isCustom ? Number(customAmount) : undefined,
        },
      })
      onClose()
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

  const canDeposit =
    selectedProductId &&
    (!isCustom || (Number(customAmount) > 0))

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) onClose() }}>
      <DialogContent onClose={onClose} className="border border-border bg-background">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <CreditCard className="size-5 text-brand" />
            <DialogTitle>Deposit to Wallet</DialogTitle>
          </div>
          <DialogDescription>
            Add store credit to your wallet balance
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 flex flex-col gap-3">
          {fixedProducts.length > 0 && (
            <div className="flex flex-col gap-2">
              <Label variant="overline">
                Select amount
              </Label>
              <div className="grid grid-cols-2 gap-2">
                {fixedProducts.map((product) => (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => {
                      setSelectedProductId(product.id)
                      setCustomAmount('')
                    }}
                    className={`rounded-lg border p-3 text-center transition-colors ${
                      selectedProductId === product.id
                        ? 'border-brand bg-brand/5'
                        : 'border-border hover:border-brand/40'
                    }`}
                  >
                    <p className="text-sm font-bold text-foreground">
                      {formatPrice(product.basePrice, 'NGN')}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {product.name}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {customProduct && (
            <div className="flex flex-col gap-2">
              <Label variant="overline">
                Custom amount
              </Label>
              <div
                onClick={() => setSelectedProductId(customProduct.id)}
                className={`rounded-lg border p-3 transition-colors ${
                  selectedProductId === customProduct.id
                    ? 'border-brand bg-brand/5'
                    : 'border-border hover:border-brand/40'
                }`}
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-muted-foreground">
                    ₦
                  </span>
                  <Input
                    type="number"
                    placeholder="Enter amount"
                    value={customAmount}
                    onChange={(e) => {
                      setCustomAmount(e.target.value)
                      setSelectedProductId(customProduct.id)
                    }}
                    className="border-0 bg-transparent p-0 text-sm font-semibold shadow-none focus-visible:ring-0"
                    min={1}
                    max={
                      customProduct.customAmountMax
                        ? Number(customProduct.customAmountMax)
                        : undefined
                    }
                  />
                </div>
                {customProduct.customAmountMax && (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Max {formatPrice(customProduct.customAmountMax, 'NGN')}
                  </p>
                )}
              </div>
            </div>
          )}

          {products.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">
              No deposit options available. Please check back later.
            </p>
          )}
        </div>

        {error && <p className="mt-3 text-xs text-red-500">{error}</p>}

        <Button
          variant="brand"
          size="lg"
          className="mt-5 w-full gap-2"
          disabled={!canDeposit || loading}
          onClick={handleDeposit}
        >
          {loading ? (
            <>
              <Spinner size="sm" />
              Processing...
            </>
          ) : (
            <>
              Deposit
              <ArrowRight className="size-4" />
            </>
          )}
        </Button>
      </DialogContent>
    </Dialog>
  )
}
