import { useEffect, useState } from 'react'
import { useRouter } from '@tanstack/react-router'
import {
  Loader2,
  Mail,
  MailCheck,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react'
import {
  getUnsharedNominations,
  shareNominationFeedback,
  shareCycleFeedback,
} from '@/lib/workspace-awards.functions'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

type UnsharedData = Awaited<ReturnType<typeof getUnsharedNominations>>
type Nomination = UnsharedData['nominations'][number]

export function ShareFeedbackDialog({
  slug,
  cycleId,
  onClose,
}: {
  slug: string
  cycleId: string
  onClose: () => void
}) {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [data, setData] = useState<UnsharedData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attributionMode, setAttributionMode] = useState<'attributed' | 'anonymous'>('attributed')
  const [excluded, setExcluded] = useState<Set<string>>(new Set())
  const [perNomAttribution, setPerNomAttribution] = useState<Map<string, 'attributed' | 'anonymous'>>(new Map())
  const [sharing, setSharing] = useState(false)
  const [success, setSuccess] = useState(false)
  const [result, setResult] = useState<{ nomineesNotified: number; nominationsProcessed: number } | null>(null)

  useEffect(() => {
    getUnsharedNominations({ data: { slug, cycleId } })
      .then((res) => {
        setData(res)
        setAttributionMode(
          (res.feedbackDefaultAttribution as 'attributed' | 'anonymous') ?? 'attributed',
        )
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load'))
      .finally(() => setLoading(false))
  }, [slug, cycleId])

  const nomineeGroups = data
    ? groupByNominee(data.nominations.filter((n) => !excluded.has(n.id)))
    : []

  const totalIncluded = data
    ? data.nominations.filter((n) => !excluded.has(n.id)).length
    : 0

  function getAttribution(nomId: string) {
    return perNomAttribution.get(nomId) ?? attributionMode
  }

  function toggleExclude(nomId: string) {
    setExcluded((prev) => {
      const next = new Set(prev)
      if (next.has(nomId)) next.delete(nomId)
      else next.add(nomId)
      return next
    })
  }

  function togglePerAttribution(nomId: string) {
    setPerNomAttribution((prev) => {
      const next = new Map(prev)
      const current = next.get(nomId) ?? attributionMode
      next.set(nomId, current === 'attributed' ? 'anonymous' : 'attributed')
      return next
    })
  }

  async function handleShare() {
    if (!data || totalIncluded === 0) return

    const allIncluded = data.nominations.filter((n) => !excluded.has(n.id))
    const allSameAttribution = allIncluded.every(
      (n) => getAttribution(n.id) === attributionMode,
    )
    const noneExcluded = excluded.size === 0

    setSharing(true)
    setError(null)
    try {
      if (noneExcluded && allSameAttribution) {
        const res = await shareCycleFeedback({
          data: { slug, cycleId, attributionMode },
        })
        setResult(res)
      } else {
        let nomineesNotified = 0
        let nominationsProcessed = 0
        for (const nom of allIncluded) {
          const res = await shareNominationFeedback({
            data: {
              slug,
              nominationId: nom.id,
              attributionMode: getAttribution(nom.id),
            },
          })
          nominationsProcessed++
          if (!res.alreadyShared) nomineesNotified++
        }
        setResult({ nomineesNotified, nominationsProcessed })
      }
      setSuccess(true)
      setTimeout(() => {
        onClose()
        router.invalidate()
      }, 2000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to share feedback')
    } finally {
      setSharing(false)
    }
  }

  return (
    <Dialog open onOpenChange={() => onClose()}>
      <DialogContent onClose={onClose} className="max-h-[90vh] max-w-lg overflow-y-auto">
        {success && result ? (
          <div className="py-6 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft">
              <MailCheck className="size-6 text-success-strong" />
            </div>
            <p className="mt-3 font-semibold text-foreground">Feedback Shared!</p>
            <p className="mt-1 text-body text-muted-foreground">
              {result.nominationsProcessed} nomination{result.nominationsProcessed !== 1 ? 's' : ''} shared
              with {result.nomineesNotified} nominee{result.nomineesNotified !== 1 ? 's' : ''}.
            </p>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Share Nomination Feedback</DialogTitle>
            </DialogHeader>

            {loading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="size-5 animate-spin text-muted-foreground" />
              </div>
            ) : error && !data ? (
              <p className="py-4 text-body text-destructive-strong">{error}</p>
            ) : !data || data.nominations.length === 0 ? (
              <div className="py-6 text-center">
                <CheckCircle2 className="mx-auto size-8 text-success-strong" />
                <p className="mt-2 text-body text-muted-foreground">
                  All nomination feedback has already been shared.
                </p>
              </div>
            ) : (
              <>
                <p className="mt-2 text-body text-muted-foreground">
                  Share what nominators said about non-winning nominees. They&apos;ll receive a notification
                  with the feedback.
                </p>

                {/* Global attribution toggle */}
                <div className="mt-4 flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2">
                  <span className="text-caption font-medium text-muted-foreground">Attribution</span>
                  <div className="flex gap-1.5">
                    {(['attributed', 'anonymous'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setAttributionMode(mode)
                          setPerNomAttribution(new Map())
                        }}
                        className={cn(
                          'flex items-center gap-1 rounded-md px-2.5 py-1 text-caption font-medium transition-colors',
                          attributionMode === mode
                            ? 'bg-brand/10 text-brand-strong'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {mode === 'attributed' ? <Eye className="size-3" /> : <EyeOff className="size-3" />}
                        {mode === 'attributed' ? 'Attributed' : 'Anonymous'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Nominations list grouped by nominee */}
                <div className="mt-4 max-h-[40vh] space-y-4 overflow-y-auto">
                  {nomineeGroups.map((group) => (
                    <div key={group.nomineeMemberId}>
                      <div className="flex items-center gap-2 mb-2">
                        {group.nomineeAvatarUrl ? (
                          <img
                            src={group.nomineeAvatarUrl}
                            alt=""
                            className="size-6 rounded-full object-cover"
                          />
                        ) : (
                          <span className="flex size-6 items-center justify-center rounded-full bg-muted text-micro font-bold">
                            {(group.nomineeName ?? 'N').charAt(0)}
                          </span>
                        )}
                        <span className="text-body font-medium text-foreground">
                          {group.nomineeName}
                        </span>
                        <span className="text-caption text-muted-foreground">
                          ({group.nominations.length} nomination{group.nominations.length !== 1 ? 's' : ''})
                        </span>
                      </div>
                      <div className="space-y-2 pl-8">
                        {group.nominations.map((nom) => (
                          <NominationRow
                            key={nom.id}
                            nomination={nom}
                            isExcluded={excluded.has(nom.id)}
                            attribution={getAttribution(nom.id)}
                            onToggleExclude={() => toggleExclude(nom.id)}
                            onToggleAttribution={() => togglePerAttribution(nom.id)}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Preview section */}
                {nomineeGroups.length > 0 && (
                  <div className="mt-4 rounded-lg border border-dashed border-border bg-muted/20 p-3">
                    <p className="mb-1.5 text-eyebrow uppercase text-muted-foreground">
                      Preview — what {nomineeGroups[0].nomineeName} will see
                    </p>
                    <p className="text-caption text-foreground">
                      <strong>You were nominated for {data.programName}!</strong>
                    </p>
                    {nomineeGroups[0].nominations
                      .filter((n) => !excluded.has(n.id))
                      .map((nom) => {
                        const source =
                          getAttribution(nom.id) === 'attributed'
                            ? nom.nominatorName ?? 'A colleague'
                            : 'A colleague'
                        return (
                          <p key={nom.id} className="mt-1 text-caption text-muted-foreground">
                            {source} nominated you: &quot;{nom.reason.length > 120 ? nom.reason.slice(0, 120) + '...' : nom.reason}&quot;
                          </p>
                        )
                      })}
                  </div>
                )}

                {error && <p className="mt-2 text-body text-destructive-strong">{error}</p>}

                <DialogFooter className="mt-4">
                  <Button type="button" variant="outline" onClick={onClose}>
                    Cancel
                  </Button>
                  <Button
                    variant="brand"
                    onClick={handleShare}
                    disabled={sharing || totalIncluded === 0}
                  >
                    {sharing ? (
                      <>
                        <Loader2 className="size-4 animate-spin" /> Sharing...
                      </>
                    ) : (
                      <>
                        <Mail className="size-4" /> Share with {nomineeGroups.length} Nominee
                        {nomineeGroups.length !== 1 ? 's' : ''}
                      </>
                    )}
                  </Button>
                </DialogFooter>
              </>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function NominationRow({
  nomination,
  isExcluded,
  attribution,
  onToggleExclude,
  onToggleAttribution,
}: {
  nomination: Nomination
  isExcluded: boolean
  attribution: 'attributed' | 'anonymous'
  onToggleExclude: () => void
  onToggleAttribution: () => void
}) {
  return (
    <div
      className={cn(
        'rounded-lg border p-2.5 text-body transition-opacity',
        isExcluded ? 'border-border/50 opacity-40' : 'border-border',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-caption text-muted-foreground">
            by {nomination.nominatorName}
          </p>
          <p className="mt-0.5 text-body text-foreground line-clamp-3">
            {nomination.reason}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onToggleAttribution}
            title={attribution === 'attributed' ? 'Attributed — click to make anonymous' : 'Anonymous — click to attribute'}
            className={cn(
              'rounded p-1 text-muted-foreground transition-colors hover:text-foreground',
              isExcluded && 'pointer-events-none',
            )}
          >
            {attribution === 'attributed' ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
          </button>
          <label className="flex cursor-pointer items-center">
            <input
              type="checkbox"
              checked={!isExcluded}
              onChange={onToggleExclude}
              className="rounded border-border"
            />
          </label>
        </div>
      </div>
    </div>
  )
}

function groupByNominee(nominations: Nomination[]) {
  const map = new Map<
    string,
    {
      nomineeMemberId: string
      nomineeName: string
      nomineeAvatarUrl: string | null
      nominations: Nomination[]
    }
  >()
  for (const nom of nominations) {
    const existing = map.get(nom.nomineeMemberId)
    if (existing) {
      existing.nominations.push(nom)
    } else {
      map.set(nom.nomineeMemberId, {
        nomineeMemberId: nom.nomineeMemberId,
        nomineeName: nom.nomineeName,
        nomineeAvatarUrl: nom.nomineeAvatarUrl,
        nominations: [nom],
      })
    }
  }
  return Array.from(map.values())
}
