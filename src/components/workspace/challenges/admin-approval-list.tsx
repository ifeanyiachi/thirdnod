import { useState } from 'react'
import { Check, X, Loader2, ImageIcon, ExternalLink } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { approveProgressLog, rejectProgressLog } from '@/lib/workspace-challenges.functions'

type PendingLog = {
  id: string
  progressValue: number
  note: string | null
  evidenceUrl: string | null
  loggedAt: string | Date | null
  participantId: string
  memberId: string
  currentProgress: number
  userName: string | null
  userDisplayName: string | null
  userAvatar: string | null
}

export function AdminApprovalList({
  slug,
  logs: initialLogs,
  goalTarget,
  goalMetric,
  onUpdated,
}: {
  slug: string
  logs: PendingLog[]
  goalTarget: number
  goalMetric: string | null
  onUpdated?: () => void
}) {
  const [logs, setLogs] = useState(initialLogs)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [rejectingId, setRejectingId] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  async function handleApprove(logId: string) {
    setProcessingId(logId)
    try {
      await approveProgressLog({ data: { slug, progressLogId: logId } })
      setLogs((prev) => prev.filter((l) => l.id !== logId))
      onUpdated?.()
    } catch {
      // errors handled by server
    } finally {
      setProcessingId(null)
    }
  }

  async function handleReject(logId: string) {
    setProcessingId(logId)
    try {
      await rejectProgressLog({
        data: { slug, progressLogId: logId, reason: rejectReason.trim() || undefined },
      })
      setLogs((prev) => prev.filter((l) => l.id !== logId))
      setRejectingId(null)
      setRejectReason('')
      onUpdated?.()
    } catch {
      // errors handled by server
    } finally {
      setProcessingId(null)
    }
  }

  if (logs.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-muted/30 p-6 text-center text-sm text-muted-foreground">
        No pending approvals
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="text-sm font-medium text-foreground">
        Pending Approvals ({logs.length})
      </div>

      {logs.map((log) => {
        const displayName = log.userDisplayName ?? log.userName ?? 'Member'
        const isProcessing = processingId === log.id
        const isRejecting = rejectingId === log.id

        return (
          <div
            key={log.id}
            className="rounded-lg border border-border bg-white p-3 shadow-sm"
          >
            <div className="flex items-start gap-3">
              <Avatar src={log.userAvatar} name={displayName} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">
                    {displayName}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    +{log.progressValue} {goalMetric ?? 'units'}
                  </span>
                </div>

                {log.note && (
                  <p className="mt-1 text-xs text-muted-foreground">{log.note}</p>
                )}

                {log.evidenceUrl && (
                  <a
                    href={log.evidenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1 text-xs text-brand hover:underline"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ImageIcon className="size-3" />
                    View evidence
                    <ExternalLink className="size-2.5" />
                  </a>
                )}

                <div className="mt-1 text-[10px] text-muted-foreground">
                  Current: {log.currentProgress}/{goalTarget} · {log.loggedAt ? new Date(log.loggedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''}
                </div>
              </div>
            </div>

            {isRejecting ? (
              <div className="mt-3 space-y-2">
                <Input
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Reason (optional)"
                  maxLength={500}
                  className="text-xs"
                />
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleReject(log.id)}
                    disabled={isProcessing}
                    className="flex-1"
                  >
                    {isProcessing ? <Loader2 className="size-3.5 animate-spin" /> : 'Confirm Reject'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => { setRejectingId(null); setRejectReason('') }}
                    disabled={isProcessing}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex gap-2">
                <Button
                  size="sm"
                  variant="brand"
                  onClick={() => handleApprove(log.id)}
                  disabled={isProcessing}
                  className="flex-1"
                >
                  {isProcessing ? (
                    <Loader2 className="mr-1 size-3.5 animate-spin" />
                  ) : (
                    <Check className="mr-1 size-3.5" />
                  )}
                  Approve
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRejectingId(log.id)}
                  disabled={isProcessing}
                >
                  <X className="mr-1 size-3.5" />
                  Reject
                </Button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
