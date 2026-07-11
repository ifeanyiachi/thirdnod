import {
  ArrowDownLeft,
  ArrowUpRight,
  Gift,
  RefreshCw,
  ShoppingBag,
  Wrench,
  Clock,
} from 'lucide-react'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice, formatRelativeDate } from '@/lib/utils'

type Transaction = {
  id: string
  type: string
  amount: string
  balanceAfter: string
  referenceType: string | null
  referenceId: string | null
  description: string | null
  expiresAt: string | Date | null
  createdAt: string | Date | null
}

const TX_TYPE_CONFIG: Record<
  string,
  { label: string; icon: typeof Gift; color: string }
> = {
  purchase_self: {
    label: 'Deposit',
    icon: ArrowDownLeft,
    color: 'text-emerald-500',
  },
  gift_claimed: {
    label: 'Gift received',
    icon: Gift,
    color: 'text-emerald-500',
  },
  checkout_spend: {
    label: 'Purchase',
    icon: ShoppingBag,
    color: 'text-red-500',
  },
  refund: { label: 'Refund', icon: RefreshCw, color: 'text-emerald-500' },
  admin_adjustment: {
    label: 'Adjustment',
    icon: Wrench,
    color: 'text-blue-500',
  },
  expired: { label: 'Expired', icon: Clock, color: 'text-red-500' },
}

export function TransactionList({
  transactions,
  total,
  page,
  pageSize,
  loading,
  onPageChange,
}: {
  transactions: Transaction[]
  total: number
  page: number
  pageSize: number
  loading?: boolean
  onPageChange: (page: number) => void
}) {
  const totalPages = Math.ceil(total / pageSize)

  if (transactions.length === 0 && !loading) {
    return (
      <div className="flex flex-col items-center gap-2 py-12 text-center">
        <Clock className="size-8 text-muted-foreground/30" />
        <p className="text-sm text-muted-foreground">No transactions yet</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1">
      {loading && (
        <div className="flex items-center justify-center py-8">
          <Spinner className="text-muted-foreground" />
        </div>
      )}

      {!loading &&
        transactions.map((tx) => {
          const isCredit = Number(tx.amount) > 0
          const config = TX_TYPE_CONFIG[tx.type] ?? {
            label: tx.type,
            icon: ArrowUpRight,
            color: 'text-muted-foreground',
          }
          const Icon = config.icon

          return (
            <div
              key={tx.id}
              className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-muted/50"
            >
              <div
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full bg-muted',
                  config.color,
                )}
              >
                <Icon className="size-3.5" />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">
                  {config.label}
                </p>
                {tx.description && (
                  <p className="truncate text-xs text-muted-foreground">
                    {tx.description}
                  </p>
                )}
              </div>

              <div className="text-right">
                <p
                  className={cn(
                    'text-sm font-semibold',
                    isCredit ? 'text-emerald-600' : 'text-red-500',
                  )}
                >
                  {isCredit ? '+' : ''}
                  {formatPrice(tx.amount, 'NGN')}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {formatRelativeDate(tx.createdAt)}
                </p>
              </div>
            </div>
          )
        })}

      {totalPages > 1 && (
        <div className="mt-3 flex items-center justify-between border-t border-border px-3 pt-3">
          <p className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </p>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1}
              className="rounded px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages}
              className="rounded px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
