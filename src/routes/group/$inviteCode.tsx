import { createFileRoute, Outlet } from '@tanstack/react-router'

export const Route = createFileRoute('/group/$inviteCode')({
  component: () => <Outlet />,
})
