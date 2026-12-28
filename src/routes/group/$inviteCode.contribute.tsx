import { createFileRoute, redirect } from '@tanstack/react-router'
import { inviteSearch } from '@/lib/group-invite-links'

/** Where people came back to edit their card before signing links were shortened. */
export const Route = createFileRoute('/group/$inviteCode/contribute')({
  validateSearch: inviteSearch,
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: '/s/$code/contribute', params: { code: params.inviteCode }, search, replace: true })
  },
})
