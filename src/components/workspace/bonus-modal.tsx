import { useState, useEffect } from 'react'
import { useRouter } from '@tanstack/react-router'
import { Zap, Coins, Repeat, Users } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { MemberPicker } from '@/components/workspace/member-picker'
import type { PickableMember } from '@/components/workspace/member-picker'
import {
  giveBonus,
  giveBatchBonus,
  getManagerBudget,
  getBonusTemplates,
} from '@/lib/workspace-bonus.functions'
import { Textarea } from '@/components/ui/textarea'

type Template = {
  id: string
  label: string
  reason: string
  suggestedPoints: number | null
}

export function BonusModal({
  slug,
  currentUserId,
  members,
  memberIdMap,
  preselectedRecipient,
  onClose,
}: {
  slug: string
  currentUserId: string
  members: PickableMember[]
  memberIdMap: Record<string, string>
  preselectedRecipient?: PickableMember
  onClose: () => void
}) {
  const router = useRouter()
  const [recipient, setRecipient] = useState<PickableMember | null>(
    preselectedRecipient ?? null,
  )
  const [batchMode, setBatchMode] = useState(false)
  const [batchRecipients, setBatchRecipients] = useState<PickableMember[]>([])
  const [points, setPoints] = useState(50)
  const [reason, setReason] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [successCount, setSuccessCount] = useState(1)
  const [budget, setBudget] = useState<{
    allocated: number
    used: number
    remaining: number
    period: string
  } | null>(null)
  const [budgetLoading, setBudgetLoading] = useState(true)
  const [templates, setTemplates] = useState<Template[]>([])

  useEffect(() => {
    setBudgetLoading(true)
    getManagerBudget({ data: { slug } })
      .then((b) => {
        setBudget(b)
        if (b && points > b.remaining) {
          setPoints(Math.min(50, b.remaining))
        }
      })
      .catch(() => {})
      .finally(() => setBudgetLoading(false))
  }, [slug])

  useEffect(() => {
    getBonusTemplates({ data: { slug } })
      .then((t) => setTemplates(t as Template[]))
      .catch(() => {})
  }, [slug])

  const periodLabel =
    budget?.period === 'quarterly'
      ? 'this quarter'
      : budget?.period === 'annual'
        ? 'this year'
        : 'this month'

  async function handleSubmit() {
    if (batchMode) {
      if (batchRecipients.length === 0) return
      setError(null)
      setSubmitting(true)
      try {
        const memberIds = batchRecipients
          .map((r) => memberIdMap[r.userId])
          .filter(Boolean)
        if (memberIds.length === 0) throw new Error('Could not resolve members')
        const result = await giveBatchBonus({
          data: {
            slug,
            recipientMemberIds: memberIds,
            points,
            reason: reason.trim() || undefined,
          },
        })
        setSuccessCount(result.count)
        setSuccess(true)
        router.invalidate()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong')
      } finally {
        setSubmitting(false)
      }
    } else {
      if (!recipient) return
      setError(null)
      setSubmitting(true)
      try {
        const memberId = memberIdMap[recipient.userId]
        if (!memberId) throw new Error('Could not resolve member')
        await giveBonus({
          data: {
            slug,
            recipientMemberId: memberId,
            points,
            reason: reason.trim() || undefined,
          },
        })
        setSuccessCount(1)
        setSuccess(true)
        router.invalidate()
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Something went wrong')
      } finally {
        setSubmitting(false)
      }
    }
  }

  function handleQuickRepeat() {
    setSuccess(false)
    setRecipient(null)
    setBatchRecipients([])
  }

  if (success) {
    return (
      <Dialog open onOpenChange={() => onClose()}>
        <DialogContent onClose={onClose} className="max-w-sm text-center">
          <div className="flex flex-col items-center gap-3 py-6">
            <div className="flex size-14 items-center justify-center rounded-full bg-success-soft">
              <Zap className="size-7 text-success-strong" />
            </div>
            <p className="text-title-sm font-semibold text-foreground">
              {successCount > 1 ? `${successCount} Bonuses Sent!` : 'Bonus Sent!'}
            </p>
            <p className="text-body text-muted-foreground">
              {successCount > 1
                ? `${successCount} people received `
                : `${recipient?.userName} received `}
              <span className="font-semibold text-foreground">{points} points</span>
              {successCount > 1 ? ' each' : ''}
            </p>
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button
              variant="outline"
              onClick={handleQuickRepeat}
              className="w-full gap-2"
            >
              <Repeat className="size-4" />
              Give Same Bonus to Another
            </Button>
            <Button variant="brand" onClick={onClose} className="w-full">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Zap className="size-5 text-warning-strong" />
            Give Bonus
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Budget display */}
          {budgetLoading ? (
            <div className="h-8 animate-pulse rounded-lg bg-muted" />
          ) : budget ? (
            <div className="flex items-center justify-between rounded-lg bg-warning-soft px-3 py-2">
              <span className="text-caption text-warning-strong">
                Budget {periodLabel}
              </span>
              <span className="text-body font-semibold text-warning-strong">
                {budget.remaining} / {budget.allocated} pts remaining
              </span>
            </div>
          ) : (
            <div className="rounded-lg bg-destructive-soft px-3 py-2 text-caption text-destructive-strong">
              Bonuses are not enabled for this workspace.
            </div>
          )}

          {/* Mode toggle */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setBatchMode(false)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-caption font-medium transition-colors ${
                !batchMode
                  ? 'bg-brand/10 text-brand-strong'
                  : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              <Zap className="size-3.5" />
              Individual
            </button>
            <button
              type="button"
              onClick={() => setBatchMode(true)}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-caption font-medium transition-colors ${
                batchMode
                  ? 'bg-brand/10 text-brand-strong'
                  : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              <Users className="size-3.5" />
              Batch
            </button>
          </div>

          {/* Recipient picker */}
          <div>
            <label className="mb-1.5 block text-body font-medium text-foreground">
              {batchMode ? 'Recipients' : 'Recipient'}
            </label>
            {batchMode ? (
              <BatchMemberPicker
                members={members}
                currentUserId={currentUserId}
                selected={batchRecipients}
                onSelect={setBatchRecipients}
              />
            ) : (
              <MemberPicker
                members={members}
                currentUserId={currentUserId}
                selected={recipient}
                onSelect={setRecipient}
              />
            )}
            {batchMode && batchRecipients.length > 0 && budget && (
              <p className="mt-1 text-micro text-muted-foreground">
                Total cost: {points * batchRecipients.length} pts ({batchRecipients.length} people × {points} pts)
              </p>
            )}
          </div>

          {/* Template picker */}
          {templates.length > 0 && (
            <div>
              <label className="mb-1.5 block text-body font-medium text-foreground">
                Quick Template
              </label>
              <div className="flex flex-wrap gap-1.5">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setReason(t.reason)
                      if (t.suggestedPoints) setPoints(t.suggestedPoints)
                    }}
                    className="rounded-full border border-border px-2.5 py-1 text-caption text-muted-foreground transition-colors hover:border-brand hover:text-brand-strong"
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Points input */}
          <div>
            <label className="mb-1.5 block text-body font-medium text-foreground">
              Points
            </label>
            <div className="flex items-center gap-3">
              <div className="flex items-stretch overflow-hidden rounded-lg border border-border">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Decrease points"
                  onClick={() =>
                    setPoints((p) => Math.max(10, p - 5))
                  }
                  disabled={!budget || points <= 10}
                  className="flex w-9 items-center justify-center bg-muted/40 text-title-sm leading-none text-foreground transition-colors hover:bg-muted disabled:opacity-40 font-normal"
                >
                  −
                </button>
                <div className="flex items-center gap-1.5 px-3">
                  <Coins className="size-4 text-warning-strong" />
                  <input
                    type="number"
                    min={10}
                    max={budget?.remaining ? Math.min(200, budget.remaining) : 200}
                    value={points}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      if (!isNaN(v)) setPoints(v)
                    }}
                    onBlur={() =>
                      setPoints((p) =>
                        Math.min(
                          budget?.remaining ? Math.min(200, budget.remaining) : 200,
                          Math.max(10, p || 10),
                        ),
                      )
                    }
                    className="w-12 border-0 bg-transparent text-center text-body-lg font-semibold text-foreground outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                    disabled={!budget}
                  />
                  <span className="text-caption text-muted-foreground">pts</span>
                </div>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Increase points"
                  onClick={() =>
                    setPoints((p) =>
                      Math.min(
                        budget?.remaining ? Math.min(200, budget.remaining) : 200,
                        p + 5,
                      ),
                    )
                  }
                  disabled={
                    !budget ||
                    points >= (budget?.remaining ? Math.min(200, budget.remaining) : 200)
                  }
                  className="flex w-9 items-center justify-center bg-muted/40 text-title-sm leading-none text-foreground transition-colors hover:bg-muted disabled:opacity-40 font-normal"
                >
                  +
                </button>
              </div>
              <span className="text-caption text-muted-foreground">
                Between 10 and{' '}
                {budget?.remaining ? Math.min(200, budget.remaining) : 200} per bonus
              </span>
            </div>
          </div>

          {/* Reason */}
          <div>
            <label className="mb-1.5 block text-body font-medium text-foreground">
              Reason
            </label>
            <Textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="What did they do that deserves a bonus?"
              rows={3}
              maxLength={1000}
              className="resize-none bg-white"
            />
            <p className="mt-0.5 text-right text-micro text-muted-foreground">
              {reason.length}/1000
            </p>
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
              submitting ||
              (!batchMode && !recipient) ||
              (batchMode && batchRecipients.length === 0) ||
              !budget ||
              points < 10
            }
          >
            {submitting
              ? 'Sending...'
              : batchMode
                ? `Give ${points} pts × ${batchRecipients.length}`
                : `Give ${points} Points`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function BatchMemberPicker({
  members,
  currentUserId,
  selected,
  onSelect,
}: {
  members: PickableMember[]
  currentUserId: string
  selected: PickableMember[]
  onSelect: (members: PickableMember[]) => void
}) {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)

  const eligible = members.filter(
    (m) => m.userId !== currentUserId && !selected.some((s) => s.userId === m.userId),
  )
  const filtered = query.trim()
    ? eligible.filter(
        (m) =>
          m.userName?.toLowerCase().includes(query.toLowerCase()) ||
          m.userEmail.toLowerCase().includes(query.toLowerCase()),
      )
    : eligible

  function addMember(m: PickableMember) {
    onSelect([...selected, m])
    setQuery('')
  }

  function removeMember(userId: string) {
    onSelect(selected.filter((s) => s.userId !== userId))
  }

  return (
    <div>
      {selected.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {selected.map((m) => (
            <span
              key={m.userId}
              className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-0.5 text-caption font-medium text-foreground"
            >
              {m.userName || m.userEmail}
              <button
                type="button"
                onClick={() => removeMember(m.userId)}
                className="ml-0.5 text-muted-foreground hover:text-foreground"
              >
                ×
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="relative">
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          placeholder={selected.length > 0 ? 'Add more...' : 'Search members...'}
          className="w-full rounded-lg border border-border bg-white px-3 py-2 text-body text-foreground placeholder:text-muted-foreground focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
        />

        {open && filtered.length > 0 && (
          <div className="absolute top-full z-50 mt-1 max-h-40 w-full overflow-y-auto rounded-lg border border-border bg-white shadow-md">
            {filtered.slice(0, 10).map((m) => (
              <button
                key={m.userId}
                type="button"
                onClick={() => addMember(m)}
                className="flex w-full items-center gap-2 px-3 py-2 text-left text-body hover:bg-muted"
              >
                <span className="font-medium text-foreground">{m.userName || m.userEmail}</span>
                {m.department && (
                  <span className="text-caption text-muted-foreground">{m.department}</span>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
