import { createFileRoute, redirect } from '@tanstack/react-router'

export const Route = createFileRoute('/_protected/workspace/$slug/org/')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: `/workspace/${params.slug}/org/people` as '/' })
  },
})
