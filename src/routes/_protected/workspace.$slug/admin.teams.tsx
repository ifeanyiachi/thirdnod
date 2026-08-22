import { createFileRoute, redirect } from '@tanstack/react-router'

// Teams moved into the People & Teams hub (Phase 2). This route now redirects.
export const Route = createFileRoute('/_protected/workspace/$slug/admin/teams')({
  beforeLoad: ({ params }) => {
    throw redirect({ to: `/workspace/${params.slug}/org/teams` as '/' })
  },
})
