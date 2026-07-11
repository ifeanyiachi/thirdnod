import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { getSession } from '@/lib/auth.functions'
import { getUserWorkspaces } from '@/lib/workspace.functions'
import { getUserUsername } from '@/lib/dashboard.functions'
import { getWallet } from '@/lib/store-credit.functions'
import { ErrorScreen } from '@/components/error-screen'

export const Route = createFileRoute('/_protected')({
  beforeLoad: async ({ location }) => {
    const session = await getSession()
    if (!session) {
      const raw = location.href
      const returnTo = raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') ? raw : '/'
      throw redirect({
        to: '/login',
        search: { redirect: returnTo },
        replace: true,
      })
    }
    const [username, workspaces, wallet] = await Promise.all([
      getUserUsername({ data: session.user.id }),
      getUserWorkspaces().catch(() => []),
      getWallet().catch(() => null),
    ])
    return {
      user: { ...session.user, username },
      workspaces,
      walletBalance: wallet ? Number(wallet.balance) : null,
    }
  },
  errorComponent: ErrorScreen,
  component: () => <Outlet />,
})
