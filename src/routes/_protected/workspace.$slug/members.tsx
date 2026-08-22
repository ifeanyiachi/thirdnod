import { createFileRoute, redirect } from '@tanstack/react-router'

// Members moved into the People & Teams hub (Phase 2). This route now redirects.
export const Route = createFileRoute('/_protected/workspace/$slug/members')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: `/workspace/${params.slug}/org/people` as '/' })
  },
})
