import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod/v4'
import { getPublishedGroupNod } from '@/lib/group-publish.functions'
import { getDesignDefaults } from '@/lib/assets.functions'
import { GroupCardPage, groupCardHead } from '@/components/nods/group-card-page'
import { BOARD_STYLE } from '@/components/pinboard/design'

/** A sent card by its id: links from before cards had short codes (/c/ and /g/). */
export const Route = createFileRoute('/n/group/$groupId')({
  // `for` is the key in the recipient's own link (src/lib/recipient-link.ts). `w` marks the link in
  // our WhatsApp message, and is listed so it stays in the address until useWhatsAppOpened reads it.
  validateSearch: z.object({ for: z.string().max(64).optional().catch(undefined), w: z.literal(1).optional().catch(undefined) }),
  loaderDeps: ({ search }) => ({ recipientKey: search.for }),
  loader: async ({ params, deps }) => {
    const [data, defaults] = await Promise.all([
      getPublishedGroupNod({ data: { groupId: params.groupId, recipientKey: deps.recipientKey } }),
      getDesignDefaults(),
    ])
    return { data, defaults }
  },
  pendingComponent: () => <div className="fixed inset-0" style={BOARD_STYLE} />,
  head: ({ loaderData }) => groupCardHead(loaderData?.data),
  component: GroupNodPage,
})

function GroupNodPage() {
  return <GroupCardPage {...Route.useLoaderData()} recipientKey={Route.useSearch().for} />
}
