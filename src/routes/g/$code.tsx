import { createFileRoute } from '@tanstack/react-router'
import { getPublishedGroupNod } from '@/lib/group-publish.functions'
import { getDesignDefaults } from '@/lib/assets.functions'
import { orTooManyTries } from '@/lib/link-tries'
import { GroupCardPage, groupCardHead } from '@/components/nods/group-card-page'
import { BOARD_STYLE } from '@/components/pinboard/design'

/** A sent card as its recipient sees it: the gifts, the address form and the thank-you. Only they should have this link. */
export const Route = createFileRoute('/g/$code')({
  loader: async ({ params }) => {
    const [card, defaults] = await Promise.all([
      orTooManyTries(getPublishedGroupNod({ data: { recipientCode: params.code } })),
      getDesignDefaults(),
    ])
    return { ...card, defaults }
  },
  pendingComponent: () => <div className="fixed inset-0" style={BOARD_STYLE} />,
  head: ({ loaderData }) => groupCardHead(loaderData?.data),
  component: CardPage,
})

function CardPage() {
  const { code } = Route.useParams()
  return <GroupCardPage {...Route.useLoaderData()} recipientKey={code} />
}
