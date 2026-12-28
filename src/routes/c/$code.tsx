import { createFileRoute } from '@tanstack/react-router'
import { getPublishedGroupNod } from '@/lib/group-publish.functions'
import { getDesignDefaults } from '@/lib/assets.functions'
import { orTooManyTries } from '@/lib/link-tries'
import { GroupCardPage, groupCardHead } from '@/components/nods/group-card-page'
import { BOARD_STYLE } from '@/components/pinboard/design'

/** A sent card for everyone else: signers and the wall. */
export const Route = createFileRoute('/c/$code')({
  loader: async ({ params }) => {
    const [card, defaults] = await Promise.all([
      orTooManyTries(getPublishedGroupNod({ data: { publicCode: params.code } })),
      getDesignDefaults(),
    ])
    return { ...card, defaults }
  },
  pendingComponent: () => <div className="fixed inset-0" style={BOARD_STYLE} />,
  head: ({ loaderData }) => groupCardHead(loaderData?.data),
  component: CardPage,
})

function CardPage() {
  return <GroupCardPage {...Route.useLoaderData()} />
}
