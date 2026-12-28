import { createFileRoute, redirect } from '@tanstack/react-router'
import { inviteSearch } from '@/lib/group-invite-links'

/** Where signing links pointed before they were shortened. Those already sent have to keep working. */
export const Route = createFileRoute('/group/$inviteCode/')({
  validateSearch: inviteSearch,
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: '/s/$code', params: { code: params.inviteCode }, search, replace: true })
  },
})
