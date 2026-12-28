import { createFileRoute, Link } from '@tanstack/react-router'
import {
  getGroupNodByInviteForContribute,
  contributeToGroupNodViaInvite,
} from '@/lib/group-contributions.functions'
import { getActiveAssets } from '@/lib/assets.functions'
import { orTooManyTries } from '@/lib/link-tries'
import { afterSignLink, ComposeBackLabel, GroupCompose } from '@/components/nods/group-compose'
import type { Background, Swatch } from '@/components/nods/nod-editor.types'
import { Skeleton } from '@/components/ui/skeleton'
import { buttonVariants } from '@/components/ui/app-button'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/s/$code/contribute')({
  // A personal link (their own code, or `c` on older ones) fills their seat
  // instead of adding a second one, and reopens the card for editing once
  // they've signed (decision 7).
  loaderDeps: ({ search }) => ({ c: search.c }),
  loader: async ({ params, deps }) => {
    const [{ data: groupData, tooManyTries }, assets] = await Promise.all([
      orTooManyTries(getGroupNodByInviteForContribute({ data: { inviteCode: params.code, contributorId: deps.c } })),
      getActiveAssets(),
    ])
    return { groupData, tooManyTries, ...assets }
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
      { title: 'Sign the nod — Thirdnod' },
      { name: 'description', content: 'Add your message to a Group Nod on Thirdnod' },
    ],
  }),
  component: GuestComposePage,
})

function GuestComposePage() {
  const { groupData, tooManyTries, backgrounds, swatches, fonts } = Route.useLoaderData()
  const { code } = Route.useParams()
  const { c: contributorId } = Route.useSearch()

  if (!groupData) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4">
        <h1 className="text-title-lg text-foreground">Unable to sign</h1>
        <p className="mt-2 text-center text-body text-muted-foreground">
          {tooManyTries
            ? 'Too many tries. Please wait an hour, then open your link again.'
            : 'This nod may have been deleted or already sent, or you’ve already signed it.'}
        </p>
        <Link
          to="/s/$code"
          params={{ code }}
          className={cn(buttonVariants(), 'mt-6')}
        >
          Go back
        </Link>
      </div>
    )
  }

  const { group, existingCard, invitee } = groupData
  const editLink = invitee ? `/s/${code}/contribute${contributorId ? `?c=${contributorId}` : ''}` : null

  return (
    <GroupCompose
      group={{
        occasion: groupData.occasion,
        title: group.title,
        cover: groupData.cover,
        recipientName: groupData.recipientName,
        inviteCode: group.inviteCode,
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
        <Link to="/s/$code" params={{ code }} search={{ c: contributorId }} aria-label="Back to the invite">
          <ComposeBackLabel />
        </Link>
      }
      submit={(payload) =>
        contributeToGroupNodViaInvite({
          data: {
            ...payload,
            contributorName: payload.contributorName ?? '',
            inviteCode: code,
            contributorId,
            replaceExisting: existingCard ? true : undefined,
          },
        })
      }
      afterSign={({ email }) => (
        <>
          {editLink ? (
            // Their personal link is the key to their card (decision 7).
            <a href={editLink} className={afterSignLink}>
              Edit my card
            </a>
          ) : groupData.isAuthenticated ? (
            <a
              href={`/groups/${group.id}/contribute?rewrite=true`}
              className={afterSignLink}
            >
              Edit my card
            </a>
          ) : email ? (
            // Shared link: signing in with the email they gave finds their card.
            <a
              href={`/login?redirect=${encodeURIComponent(`/groups/${group.id}/contribute?rewrite=true`)}`}
              className={afterSignLink}
            >
              Sign in as {email} to edit your card later
            </a>
          ) : null}
          {!groupData.isAuthenticated && (
            <a
              href={`/signup?redirect=${encodeURIComponent(`/s/${code}`)}`}
              className={afterSignLink}
            >
              Create a free account to hear when {groupData.recipientName ?? 'they'} reacts
            </a>
          )}
        </>
      )}
    />
  )
}
