import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { getSession } from '@/lib/auth.functions'
import { ErrorScreen } from '@/components/error-screen'

export const Route = createFileRoute('/_auth')({
  beforeLoad: async () => {
    const session = await getSession()
    if (session) {
      throw redirect({ to: '/nods', replace: true })
    }
  },
  errorComponent: ErrorScreen,
  component: Outlet,
})
