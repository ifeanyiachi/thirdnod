import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { getGroupNod } from '@/lib/group-nods.functions'
import { resolveOccasionKey } from '@/lib/occasions'
import { Button } from '@/components/ui/button'
import { GiftConfigForm } from '@/components/nods/gift-config-form'

export const Route = createFileRoute('/_protected/groups/$groupId/gift')({
  loader: ({ params }) => getGroupNod({ data: params.groupId }),
  component: GiftStepPage,
})

function GiftStepPage() {
  const data = Route.useLoaderData()
  const { groupId } = Route.useParams()
  const navigate = useNavigate()

  const group = data.group
  const occasion = resolveOccasionKey(group.occasion)
  const recipientName = data.recipient?.recipientName ?? null

  const goToDashboard = () =>
    navigate({ to: '/groups/$groupId', params: { groupId } })

  // Contributors reach this via the invite flow, not the setup step.
  if (!data.isOrganizer) {
    goToDashboard()
    return null
  }

  const initialCollectiveGift =
    data.collectiveGift && group.collectiveGiftId
      ? {
          id: group.collectiveGiftId,
          name: data.collectiveGift.name,
          imageUrl: data.collectiveGift.imageUrl,
          price: data.collectiveGift.price,
        }
      : null

  return (
    <div
      className="gathering-surface min-h-screen"
      data-occasion={occasion ?? undefined}
      style={{ backgroundImage: 'linear-gradient(to bottom, var(--gather-surface), var(--gather-surface-2))' }}
    >
      <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-[var(--gather-seat-dim)] bg-[var(--gather-surface)]/85 px-4 backdrop-blur md:px-6">
        <Link to="/groups/$groupId" params={{ groupId }}>
          <Button
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 rounded-full border-[var(--gather-seat-dim)] bg-transparent px-3.5 text-xs font-medium text-[var(--gather-ink)]"
          >
            <ArrowLeft className="size-3.5" />
            <span className="hidden sm:inline">Go back</span>
          </Button>
        </Link>
        <h1 className="font-heading text-lg font-normal tracking-tight text-[var(--gather-ink)] md:text-xl">
          Add a gift?
        </h1>
      </header>

      <div className="mx-auto w-full max-w-xl px-4 pb-16 pt-8 md:pt-12">
        <div className="space-y-6">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-heading text-2xl tracking-tight text-[var(--gather-ink)]">
                Chipping in on a gift?
              </h2>
              <span className="rounded-full bg-[var(--gather-ink)]/8 px-2.5 py-0.5 text-[11px] font-medium text-[var(--gather-ink-soft)]">
                Optional
              </span>
            </div>
            <p className="mt-1 text-sm text-[var(--gather-ink-soft)]">
              Add one shared gift, let everyone bring their own, or skip it and keep
              {recipientName ? ` ${recipientName}'s` : ' the'} gathering card-only.
            </p>
          </div>

          <GiftConfigForm
            groupId={groupId}
            initial={{
              giftMode: (group.giftMode ?? 'none') as 'none' | 'individual' | 'collective',
              collectiveGift: initialCollectiveGift,
              collectiveGiftTarget: group.collectiveGiftTarget ?? null,
              customGiftItems: group.customGiftItems ?? null,
              fundingAccountDetails: group.fundingAccountDetails ?? null,
            }}
            existingPledgeTotal={data.totalPledged}
            onSaved={goToDashboard}
            saveLabel="Save & continue"
          />

          <button
            type="button"
            onClick={goToDashboard}
            className="w-full text-center text-sm font-medium text-[var(--gather-ink-soft)] underline-offset-4 hover:text-[var(--gather-ink)] hover:underline"
          >
            Skip for now — keep it card-only
          </button>
        </div>
      </div>
    </div>
  )
}
