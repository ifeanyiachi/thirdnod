import { useState } from 'react'
import { DashboardSidebar } from '@/components/dashboard/sidebar'
import { TopBar } from '@/components/layout/top-bar'
import { MobileHeader } from '@/components/layout/mobile-header'
import { MobileTabBar } from '@/components/layout/mobile-tab-bar'
import { MobileDrawer } from '@/components/layout/mobile-drawer'

export function AppShell({
  activePage,
  profileUrl,
  userName,
  userImage,
  cartItemCount,
  walletBalance,
  workspaces,
  wishlistEnabled,
  pageTitle,
  hidePhoneTitle,
  pageDescription,
  children,
}: {
  activePage: 'dashboard' | 'nods' | 'shop' | 'groups' | 'contacts' | 'wishlist'
  profileUrl: string
  userName: string
  userImage?: string | null
  cartItemCount?: number
  walletBalance?: number | null
  workspaces?: Array<{
    id: string
    name: string
    slug: string
    logoUrl: string | null
    role: string | null
  }>
  wishlistEnabled?: boolean
  pageTitle?: string
  /** For pages whose content has its own main heading (a product). */
  hidePhoneTitle?: boolean
  pageDescription?: string
  children: React.ReactNode
}) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  return (
    <div className="flex h-screen flex-col overflow-hidden md:flex-row">
      <div className="hidden md:flex">
        <DashboardSidebar
          activePage={activePage}
          profileUrl={profileUrl}
          cartItemCount={cartItemCount}
          workspaces={workspaces}
          wishlistEnabled={wishlistEnabled}
        />
      </div>

      <MobileHeader
        userName={userName}
        userImage={userImage}
        onAvatarClick={() => setDrawerOpen(true)}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <TopBar
          userName={userName}
          userImage={userImage}
          walletBalance={walletBalance}
          pageTitle={pageTitle}
          pageDescription={pageDescription}
        />

        <main className="flex flex-1 flex-col overflow-y-auto pt-14 pb-16 md:pt-0 md:pb-0">
          {/* The top bar shows the title from md up. */}
          {pageTitle && !hidePhoneTitle && <h1 className="shrink-0 px-4 pt-5 text-title-lg text-foreground md:hidden">{pageTitle}</h1>}
          {children}
        </main>
      </div>

      <MobileTabBar activePage={activePage} cartItemCount={cartItemCount} />

      <MobileDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        profileUrl={profileUrl}
        userName={userName}
        userImage={userImage}
        workspaces={workspaces}
        wishlistEnabled={wishlistEnabled}
      />
    </div>
  )
}
