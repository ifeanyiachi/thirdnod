import { createFileRoute, Outlet, redirect } from '@tanstack/react-router'
import { getSession } from '@/lib/auth.functions'
import { getUserWorkspaces } from '@/lib/workspace.functions'
import { getUserUsername } from '@/lib/dashboard.functions'
import { getWallet } from '@/lib/store-credit.functions'
import { isWishlistFeatureEnabled } from '@/lib/wishlist.functions'
import { safeRedirectPath } from '@/lib/safe-redirect'
import { ErrorScreen } from '@/components/error-screen'

export const Route = createFileRoute('/_protected')({
  beforeLoad: async ({ location }) => {
    const session = await getSession()
    if (!session) {
      throw redirect({
        to: '/login',
        search: { redirect: safeRedirectPath(location.href) ?? '/' },
        replace: true,
      })
    }
    const [username, workspaces, wallet, wishlistEnabled] = await Promise.all([
      getUserUsername({ data: session.user.id }),
      // Refused while workspaces are off, which also hides the switcher.
      getUserWorkspaces().catch(() => undefined),
      getWallet().catch(() => null),
      isWishlistFeatureEnabled().catch(() => false),
    ])
    return {
      user: { ...session.user, username },
      workspaces,
      walletBalance: wallet ? Number(wallet.balance) : null,
      wishlistEnabled,
    }
  },
  errorComponent: ErrorScreen,
  component: () => <Outlet />,
})
