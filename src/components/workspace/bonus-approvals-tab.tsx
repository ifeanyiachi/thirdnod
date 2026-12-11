import { useEffect, useState } from 'react'
import { Check, X, Coins, Zap } from 'lucide-react'
import {
  getPendingBonuses,
  handleBonusApproval,
} from '@/lib/workspace-bonus.functions'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/workspace/empty-state'

type PendingBonus = Awaited<ReturnType<typeof getPendingBonuses>>[number]

export function BonusApprovalsTab({
  slug,
  onDecided,
}: {
  slug: string
  onDecided?: () => void
}) {
  const [rows, setRows] = useState<PendingBonus[] | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    getPendingBonuses({ data: { slug } })
      .then((r) => active && setRows(r))
      .catch(() => active && setRows([]))
    return () => {
      active = false
    }
  }, [slug])

  async function decide(id: string, action: 'approve' | 'reject') {
    setBusy(id)
    try {
      await handleBonusApproval({ data: { slug, bonusId: id, action } })
      setRows((r) => r?.filter((b) => b.id !== id) ?? null)
      onDecided?.()
    } finally {
      setBusy(null)
    }
  }

  if (!rows) {
    return (
      <div className="space-y-3">
        {[0, 1].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    )
  }

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Zap}
        title="No pending bonuses"
        description="Bonuses above the auto-approve threshold will appear here."
      />
    )
  }

  return (
    <div className="space-y-3">
      {rows.map((b) => (
        <Card key={b.id} className="flex items-center gap-4 px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-body text-foreground">
              <span className="font-semibold">{b.senderName}</span>
              <span className="text-muted-foreground"> → </span>
              <span className="font-semibold">{b.recipientName}</span>
            </p>
            {b.reason && (
              <p className="mt-0.5 truncate text-caption text-muted-foreground">
                {b.reason}
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning-soft px-2.5 py-0.5 text-caption font-semibold text-warning-strong">
            <Coins className="size-3" />
            {b.points}
          </span>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={busy === b.id}
              onClick={() => decide(b.id, 'reject')}
              className="gap-1"
            >
              <X className="size-3.5" />
              Reject
            </Button>
            <Button
              variant="brand"
              size="sm"
              disabled={busy === b.id}
              onClick={() => decide(b.id, 'approve')}
              className="gap-1"
            >
              <Check className="size-3.5" />
              Approve
            </Button>
          </div>
        </Card>
      ))}
    </div>
  )
}
