import { createFileRoute, Link } from '@tanstack/react-router'
import {
  getGroupNodByInviteForContribute,
  contributeToGroupNodViaInvite,
} from '@/lib/group-contributions.functions'
import { getActiveAssets } from '@/lib/assets.functions'
import { ComposeBackLabel, GroupCompose } from '@/components/nods/group-compose'
import type { Background, Swatch } from '@/components/nods/nod-editor.types'
import { Skeleton } from '@/components/ui/skeleton'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const Route = createFileRoute('/group/$inviteCode/contribute')({
  // `c` is the invited person's row id from their personal invite link, so the
  // card fills their seat instead of adding a second one, and reopens it for
  // editing once they've signed (decision 7).
  validateSearch: (search: Record<string, unknown>): { c?: string } =>
    typeof search.c === 'string' && UUID_RE.test(search.c) ? { c: search.c } : {},
  loaderDeps: ({ search }) => ({ c: search.c }),
  loader: async ({ params, deps }) => {
    const [groupData, assets] = await Promise.all([
      getGroupNodByInviteForContribute({
        data: deps.c ? { inviteCode: params.inviteCode, contributorId: deps.c } : params.inviteCode,
      }),
      getActiveAssets(),
    ])
    return { groupData, ...assets }
  },
  pendingComponent: () => (
    <div className="min-h-screen bg-background px-4 py-6">
      <div className="mx-auto max-w-xl">
        <Skeleton className="h-8 w-20 rounded-full" />
        <Skeleton className="mx-auto mt-6 h-[300px] w-full rounded-2xl" />
        <Skeleton className="mt-6 h-48 w-full rounded-2xl" />
      </div>
    </div>
  ),
  head: () => ({
    meta: [
      { title: 'Sign the card — Thirdnod' },
      { name: 'description', content: 'Add your message to a group card on Thirdnod' },
    ],
  }),
  component: GuestComposePage,
})

function GuestComposePage() {
  const { groupData, backgrounds, swatches, fonts } = Route.useLoaderData()
  const { inviteCode } = Route.useParams()
  const { c: contributorId } = Route.useSearch()

  if (!groupData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
        <h1 className="font-heading text-2xl font-normal text-foreground">Unable to sign</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          This card may have been deleted or already sent, or you&rsquo;ve already signed it.
        </p>
        <Link
          to="/group/$inviteCode"
          params={{ inviteCode }}
          className="mt-6 rounded-full bg-foreground px-6 py-2 text-sm font-medium text-background hover:opacity-90"
        >
          Go back
        </Link>
      </div>
    )
  }

  const { group, existingCard, invitee } = groupData
  const editLink = contributorId ? `/group/${inviteCode}/contribute?c=${contributorId}` : null

  return (
    <GroupCompose
      group={{
        occasion: groupData.occasion,
        recipientName: groupData.recipientName,
        inviteCode,
        themeLocked: group.themeLocked ?? false,
        lockedBackground: (groupData.lockedBackground as Background | null) ?? null,
        lockedSwatch: (groupData.lockedSwatch as Swatch | null) ?? null,
        giftMode: group.giftMode ?? 'none',
        collectiveGift: groupData.collectiveGift,
        customGiftItems: group.customGiftItems ?? null,
        fundingAccountDetails: group.fundingAccountDetails ?? null,
        collectiveGiftTarget: group.collectiveGiftTarget ?? null,
        totalPledged: groupData.totalPledged ?? 0,
      }}
      backgrounds={backgrounds}
      swatches={swatches}
      fonts={fonts}
      guest={{ name: groupData.userName ?? invitee?.name ?? '', email: groupData.userEmail ?? '' }}
      existingCard={existingCard}
      backLink={
        <Link to="/group/$inviteCode" params={{ inviteCode }} search={{}} aria-label="Back to the invite">
          <ComposeBackLabel />
        </Link>
      }
      submit={(payload) =>
        contributeToGroupNodViaInvite({
          data: {
            ...payload,
            contributorName: payload.contributorName ?? '',
            inviteCode,
            contributorId,
            replaceExisting: existingCard ? true : undefined,
          },
        })
      }
      afterSign={({ email }) => (
        <>
          {editLink ? (
            // Their personal link is the key to their card (decision 7).
            <a href={editLink} className="text-sm font-medium text-[var(--gather-ink)] underline-offset-4 hover:underline">
              Edit my card
            </a>
          ) : groupData.isAuthenticated ? (
            <a
              href={`/groups/${group.id}/contribute?rewrite=true`}
              className="text-sm font-medium text-[var(--gather-ink)] underline-offset-4 hover:underline"
            >
              Edit my card
            </a>
          ) : email ? (
            // Shared link: signing in with the email they gave finds their card.
            <a
              href={`/login?redirect=${encodeURIComponent(`/groups/${group.id}/contribute?rewrite=true`)}`}
              className="text-sm text-[var(--gather-ink-soft)] underline-offset-4 hover:text-[var(--gather-ink)] hover:underline"
            >
              Sign in as {email} to edit your card later
            </a>
          ) : null}
          {!groupData.isAuthenticated && (
            <a
              href={`/signup?redirect=${encodeURIComponent(`/group/${inviteCode}`)}`}
              className="text-xs text-[var(--gather-ink-soft)] underline-offset-4 hover:underline"
            >
              Create a free account to hear when {groupData.recipientName ?? 'they'} reacts
            </a>
          )}
        </>
      )}
    />
  )
}
