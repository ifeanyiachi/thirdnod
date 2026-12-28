import { createFileRoute, Outlet } from '@tanstack/react-router'
import { inviteSearch } from '@/lib/group-invite-links'

/** Signing a card. The code is the card's own, shared with everyone, or one invited person's. */
export const Route = createFileRoute('/s/$code')({
  validateSearch: inviteSearch,
  component: () => <Outlet />,
})
