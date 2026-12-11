import { createFileRoute, useNavigate, useRouter, redirect } from '@tanstack/react-router'
import { useState } from 'react'
import { usePermissions } from '@/hooks/use-permissions'
import { effectiveRole, hasPermission } from '@/lib/permissions'
import type { StoredWorkspaceRole } from '@/lib/permissions'
import { ClipboardList, Check, X as XIcon, Package } from 'lucide-react'
import {
  getFulfillmentQueue,
  approveRedemption,
  markFulfilled,
  rejectRedemption,
} from '@/lib/workspace-store.functions'
import { Button } from '@/components/ui/button'
import { PageHeader } from '@/components/workspace/page-header'
import { FilterBar } from '@/components/workspace/filter-bar'
import { EmptyState } from '@/components/workspace/empty-state'
import { cn } from '@/lib/utils'

import type { StoreRedemptionStatus } from '@/lib/schemas'

type FilterStatus = 'all' | StoreRedemptionStatus

type FulfillmentSearch = {
  status?: string
}

export const Route = createFileRoute(
  '/_protected/workspace/$slug/fulfillment',
)({
  beforeLoad: ({ context }) => {
    const role = effectiveRole(context.member.role as StoredWorkspaceRole, context.isOwner)
    if (!hasPermission(role, 'fulfillment.manage')) {
      throw redirect({ to: `/workspace/${context.workspace.slug}/dashboard` as '/' })
    }
  },
  validateSearch: (search: Record<string, unknown>): FulfillmentSearch => ({
    status:
      typeof search.status === 'string' &&
      ['pending_approval', 'approved', 'fulfilled', 'rejected', 'cancelled'].includes(search.status)
        ? search.status
        : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ params, deps }) => {
    const queue = await getFulfillmentQueue({
      data: {
        slug: params.slug,
        status: deps.status as 'pending_approval' | 'approved' | 'fulfilled' | 'rejected' | 'cancelled' | undefined,
      },
    })
    return { queue }
  },
  component: FulfillmentPage,
})

const STATUS_STYLES: Record<string, { label: string; className: string }> = {
  pending_approval: { label: 'Pending', className: 'bg-warning-soft text-warning-strong' },
  approved: { label: 'Approved', className: 'bg-info-soft text-info-strong' },
  fulfilled: { label: 'Fulfilled', className: 'bg-success-soft text-success-strong' },
  rejected: { label: 'Rejected', className: 'bg-destructive-soft text-destructive-strong' },
  cancelled: { label: 'Cancelled', className: 'bg-muted text-muted-foreground' },
}

const FILTER_OPTIONS: { value: FilterStatus; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'pending_approval', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'fulfilled', label: 'Fulfilled' },
  { value: 'rejected', label: 'Rejected' },
]

function FulfillmentPage() {
  const { member, isOwner } = Route.useRouteContext()
  const { queue } = Route.useLoaderData()
  const { slug } = Route.useParams()
  const searchParams = Route.useSearch()
  const navigate = useNavigate()
  const router = useRouter()

  const { isAdmin } = usePermissions(member.role, isOwner)

  if (!isAdmin) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-body text-muted-foreground">
          Only workspace admins can access the fulfillment queue.
        </p>
      </div>
    )
  }

  const currentFilter: FilterStatus = (searchParams.status as FilterStatus) ?? 'all'

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 sm:px-8 py-8">
        <PageHeader
          title="Fulfillment Queue"
          subtitle="Manage store redemption requests from members"
          className="mb-8"
        />

        <div className="mb-6">
          <FilterBar
            options={FILTER_OPTIONS}
            value={currentFilter}
            onChange={(v) =>
              navigate({
                to: '/workspace/$slug/fulfillment',
                params: { slug },
                search: v === 'all' ? {} : { status: v },
                replace: true,
              })
            }
          />
        </div>

        {/* Queue */}
        {queue.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={currentFilter === 'all' ? 'No redemptions yet' : 'No matching redemptions'}
            description={
              currentFilter === 'all'
                ? 'Redemption requests from members will appear here.'
                : 'Try a different filter to see other redemptions.'
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-left text-body">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-caption font-medium text-muted-foreground">
                  <th className="px-4 py-3">Member</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Points</th>
                  <th className="px-4 py-3">Requested</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {queue.map((item) => (
                  <QueueRow key={item.id} item={item} slug={slug} router={router} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

type QueueItem = Awaited<ReturnType<typeof getFulfillmentQueue>>[number]

function QueueRow({
  item,
  slug,
  router,
}: {
  item: QueueItem
  slug: string
  router: ReturnType<typeof useRouter>
}) {
  const [actionLoading, setActionLoading] = useState<string | null>(null)
  const [showReject, setShowReject] = useState(false)
  const [rejectNote, setRejectNote] = useState('')

  const statusStyle = STATUS_STYLES[item.status ?? 'cancelled'] ?? STATUS_STYLES.cancelled
  const isPending = item.status === 'pending_approval'
  const isApproved = item.status === 'approved'
  const canAct = isPending || isApproved

  async function handleAction(action: 'approve' | 'fulfill' | 'reject') {
    setActionLoading(action)
    try {
      if (action === 'approve') {
        await approveRedemption({ data: { slug, redemptionId: item.id } })
      } else if (action === 'fulfill') {
        await markFulfilled({ data: { slug, redemptionId: item.id } })
      } else {
        await rejectRedemption({
          data: { slug, redemptionId: item.id, fulfillmentNote: rejectNote.trim() || undefined },
        })
      }
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setActionLoading(null)
      setShowReject(false)
      setRejectNote('')
    }
  }

  return (
    <>
      <tr className="border-b border-border last:border-0 hover:bg-muted/30">
        <td className="px-4 py-3">
          <p className="font-medium text-foreground">{item.memberName}</p>
          <p className="text-caption text-muted-foreground">{item.memberEmail}</p>
        </td>
        <td className="px-4 py-3">
          <div className="flex items-center gap-2">
            {item.productImageUrl ? (
              <img
                src={item.productImageUrl}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-8 shrink-0 rounded object-cover"
              />
            ) : (
              <div className="flex size-8 shrink-0 items-center justify-center rounded bg-muted">
                <Package className="size-3.5 text-muted-foreground/40" />
              </div>
            )}
            <span className="text-foreground">{item.productName}</span>
          </div>
        </td>
        <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
          {item.pointsSpent}
        </td>
        <td className="px-4 py-3 text-caption tabular-nums text-muted-foreground">
          {item.createdAt
            ? new Date(item.createdAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              })
            : ''}
        </td>
        <td className="px-4 py-3">
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-micro font-medium',
              statusStyle.className,
            )}
          >
            {statusStyle.label}
          </span>
        </td>
        <td className="px-4 py-3 text-right">
          {canAct && (
            <div className="flex items-center justify-end gap-1">
              {isPending && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => handleAction('approve')}
                  disabled={!!actionLoading}
                  className="text-info-strong hover:bg-info-soft"
                >
                  <Check className="size-3" />
                  Approve
                </Button>
              )}
              {isApproved && (
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => handleAction('fulfill')}
                  disabled={!!actionLoading}
                  className="text-success-strong hover:bg-success-soft"
                >
                  <Check className="size-3" />
                  Fulfill
                </Button>
              )}
              <Button
                size="xs"
                variant="destructive"
                onClick={() => setShowReject(true)}
                disabled={!!actionLoading}
              >
                <XIcon className="size-3" />
                Reject
              </Button>
            </div>
          )}
        </td>
      </tr>
      {showReject && (
        <tr>
          <td colSpan={6} className="border-b border-border bg-destructive-soft/30 px-4 py-3">
            <div className="flex items-end gap-3">
              <div className="flex-1">
                <label className="text-caption font-medium text-muted-foreground">
                  Rejection reason (optional)
                </label>
                <input
                  type="text"
                  value={rejectNote}
                  onChange={(e) => setRejectNote(e.target.value)}
                  placeholder="e.g. Item no longer available"
                  maxLength={500}
                  className="mt-1 h-9 w-full rounded-md border border-border bg-white px-3 text-body text-foreground placeholder:text-muted-foreground/50 focus:border-ring focus:outline-none focus:ring-1 focus:ring-ring/50"
                />
              </div>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => handleAction('reject')}
                disabled={!!actionLoading}
                className="bg-destructive-strong text-white hover:bg-destructive-strong"
              >
                {actionLoading === 'reject' ? 'Rejecting...' : 'Confirm Reject'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => { setShowReject(false); setRejectNote('') }}
              >
                Cancel
              </Button>
            </div>
            <p className="mt-1.5 text-micro text-muted-foreground">
              Rejecting will refund {item.pointsSpent} points to the member and restore stock.
            </p>
          </td>
        </tr>
      )}
    </>
  )
}
