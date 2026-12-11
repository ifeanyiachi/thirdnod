import { useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Share2, Coins } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MemberPicker } from '@/components/workspace/member-picker'
import type { PickableMember } from '@/components/workspace/member-picker'
import { delegateBudget } from '@/lib/workspace-bonus.functions'

export function BonusDelegateModal({
  slug,
  currentUserId,
  members,
  memberIdMap,
  remaining,
  onClose,
}: {
  slug: string
  currentUserId: string
  members: PickableMember[]
  memberIdMap: Record<string, string>
  remaining: number
  onClose: () => void
}) {
  const router = useRouter()
  const [target, setTarget] = useState<PickableMember | null>(null)
  const [points, setPoints] = useState(Math.min(50, remaining))
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit() {
    if (!target) return
    setError(null)
    setSubmitting(true)
    try {
      const memberId = memberIdMap[target.userId]
      if (!memberId) throw new Error('Could not resolve member')
      await delegateBudget({ data: { slug, toMemberId: memberId, points } })
      router.invalidate()
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to delegate')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="size-5 text-warning-strong" />
            Delegate Budget
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="flex items-center justify-between rounded-lg bg-warning-soft px-3 py-2">
            <span className="text-caption text-warning-strong">Your remaining budget</span>
            <span className="text-body font-semibold text-warning-strong">
              {remaining} pts
            </span>
          </div>

          <p className="text-caption text-muted-foreground">
            Transfer part of your budget to another manager or team lead so they
            can give bonuses of their own.
          </p>

          <div>
            <label className="mb-1.5 block text-body font-medium text-foreground">
              Delegate to
            </label>
            <MemberPicker
              members={members}
              currentUserId={currentUserId}
              selected={target}
              onSelect={setTarget}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-body font-medium text-foreground">
              Points to delegate
            </label>
            <div className="flex items-center gap-2">
              <Coins className="size-4 text-warning-strong" />
              <Input
                type="number"
                min={1}
                max={remaining}
                value={points}
                onChange={(e) => setPoints(Number(e.target.value))}
                onBlur={() =>
                  setPoints((p) => Math.min(remaining, Math.max(1, p || 1)))
                }
                className="max-w-[150px]"
              />
            </div>
          </div>

          {error && (
            <p className="rounded-lg bg-destructive-soft px-3 py-2 text-caption text-destructive-strong">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
          <Button
            variant="brand"
            onClick={handleSubmit}
            disabled={
              submitting || !target || points < 1 || points > remaining
            }
          >
            {submitting ? 'Delegating…' : `Delegate ${points} pts`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
