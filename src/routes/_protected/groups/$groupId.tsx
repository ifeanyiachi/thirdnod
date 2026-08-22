import { createFileRoute, Outlet } from '@tanstack/react-router'

// Layout for a single gathering. The dashboard lives in the index child
// (`$groupId.index.tsx`); sibling steps like `/gift` and `/contribute` render
// full-screen in this outlet instead of on top of the dashboard.
export const Route = createFileRoute('/_protected/groups/$groupId')({
  component: () => <Outlet />,
})
