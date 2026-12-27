import { createFileRoute, Link } from '@tanstack/react-router'
import { z } from 'zod/v4'
import { getPublishedGroupNod } from '@/lib/group-publish.functions'
import { getDesignDefaults } from '@/lib/assets.functions'
import { GroupEnvelope } from '@/components/nods/group-envelope'
import { PinboardPage } from '@/components/pinboard/board'
import { BOARD_STYLE } from '@/components/pinboard/design'
import { buttonVariants } from '@/components/ui/app-button'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/n/group/$groupId')({
  // `for` is the key in the recipient's own link (src/lib/recipient-link.ts).
  validateSearch: z.object({ for: z.string().max(64).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ recipientKey: search.for }),
  loader: async ({ params, deps }) => {
    const [data, defaults] = await Promise.all([
      getPublishedGroupNod({ data: { groupId: params.groupId, recipientKey: deps.recipientKey } }),
      getDesignDefaults(),
    ])
    return { data, defaults }
  },
  pendingComponent: () => <div className="fixed inset-0" style={BOARD_STYLE} />,
  head: ({ loaderData }) => {
    const title = loaderData?.data?.title
      ? `${loaderData.data.title} — Thirdnod`
      : 'Group card — Thirdnod'
    const description = loaderData?.data?.recipientName
      ? `A group card for ${loaderData.data.recipientName}`
      : 'A group card shared via Thirdnod'

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'article' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
      ],
    }
  },
  component: GroupNodPage,
})

function GroupNodPage() {
  const { data, defaults } = Route.useLoaderData()
  const { for: recipientKey } = Route.useSearch()
  if (!data) {
    return (
      <PinboardPage>
        <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
          <h1 className="text-title-lg">Card not found</h1>
          <p className="mt-2 text-body text-ink-soft">This card may have been deleted, or it hasn't been sent yet.</p>
          <Link to="/wall" className={cn(buttonVariants(), 'mt-6')}>
            Back to the wall
          </Link>
        </div>
      </PinboardPage>
    )
  }
  return <GroupEnvelope key={data.id} data={data} defaults={defaults} recipientKey={recipientKey} />
}
