import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import {
  getGroupNodForContribute,
  contributeToGroupNod,
} from '@/lib/group-contributions.functions'
import { getActiveAssets } from '@/lib/assets.functions'
import { ComposeBackLabel, GroupCompose } from '@/components/nods/group-compose'
import type { Background, Swatch } from '@/components/nods/nod-editor.types'

export const Route = createFileRoute(
  '/_protected/groups/$groupId/contribute',
)({
  // `rewrite` reopens the caller's existing card for editing; the old card is
  // only replaced once the new one saves.
  validateSearch: (search: Record<string, unknown>): { rewrite?: boolean } =>
    search.rewrite === true || search.rewrite === 'true' ? { rewrite: true } : {},
  loaderDeps: ({ search }) => ({ rewrite: search.rewrite }),
  loader: async ({ params, deps }) => {
    const [groupData, assets] = await Promise.all([
      getGroupNodForContribute({
        data: deps.rewrite ? { groupId: params.groupId, rewrite: true } : params.groupId,
      }),
      getActiveAssets(),
    ])
    return { ...groupData, ...assets }
  },
  component: SignedInComposePage,
})

function SignedInComposePage() {
  const data = Route.useLoaderData()
  const { user } = Route.useRouteContext()
  const navigate = useNavigate()
  const { group, existingCard } = data
  const isOrganizer = group.organizerId === user.id
  const toCard = () => navigate({ to: '/groups/$groupId', params: { groupId: group.id } })

  return (
    <GroupCompose
      group={{
        occasion: data.occasion,
        recipientName: data.recipientName,
        inviteCode: group.inviteCode,
        themeLocked: group.themeLocked ?? false,
        lockedBackground: (data.lockedBackground as Background | null) ?? null,
        lockedSwatch: (data.lockedSwatch as Swatch | null) ?? null,
        giftMode: group.giftMode ?? 'none',
        collectiveGift: data.collectiveGift,
        customGiftItems: group.customGiftItems ?? null,
        fundingAccountDetails: group.fundingAccountDetails ?? null,
        collectiveGiftTarget: group.collectiveGiftTarget ?? null,
        totalPledged: data.totalPledged ?? 0,
      }}
      backgrounds={data.backgrounds}
      swatches={data.swatches}
      fonts={data.fonts}
      signerName={user.name}
      existingCard={existingCard}
      backLink={
        <Link to="/groups/$groupId" params={{ groupId: group.id }} aria-label="Back to the card">
          <ComposeBackLabel />
        </Link>
      }
      submit={(payload) =>
        contributeToGroupNod({
          data: { ...payload, groupId: group.id, replaceExisting: existingCard ? true : undefined },
        })
      }
      // The organizer goes straight back to their checklist.
      onSigned={isOrganizer ? toCard : undefined}
      afterSign={() => (
        <>
          <Link
            to="/groups/$groupId/contribute"
            params={{ groupId: group.id }}
            search={{ rewrite: true }}
            reloadDocument
            className="text-sm font-medium text-[var(--gather-ink)] underline-offset-4 hover:underline"
          >
            Edit my card
          </Link>
          <Link
            to="/groups/$groupId"
            params={{ groupId: group.id }}
            className="text-sm text-[var(--gather-ink-soft)] underline-offset-4 hover:text-[var(--gather-ink)] hover:underline"
          >
            Go to the card
          </Link>
        </>
      )}
    />
  )
}
