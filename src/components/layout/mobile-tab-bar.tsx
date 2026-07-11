import { Link } from '@tanstack/react-router'
import { BookUser, Grid2X2, Plus, ShoppingBag, Users } from 'lucide-react'
import { cn } from '@/lib/utils'

const tabs = [
  { key: 'nods', label: 'Nods', icon: Grid2X2, to: '/nods' },
  { key: 'shop', label: 'Shop', icon: ShoppingBag, to: '/shop' },
  { key: 'create', label: 'Create', icon: Plus, to: '/nods/new' },
  { key: 'contacts', label: 'Contacts', icon: BookUser, to: '/contacts' },
  { key: 'groups', label: 'Groups', icon: Users, to: '/groups' },
] as const

export function MobileTabBar({
  activePage,
  cartItemCount,
}: {
  activePage: string
  cartItemCount?: number
}) {
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-border bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="flex h-14 items-center justify-around">
        {tabs.map((tab) => {
          const isCreate = tab.key === 'create'
          const isActive = tab.key === activePage

          if (isCreate) {
            return (
              <Link
                key={tab.key}
                to={tab.to}
                search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }}
                className="flex flex-col items-center gap-0.5"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-brand-foreground shadow-sm">
                  <Plus className="size-5" />
                </div>
              </Link>
            )
          }

          return (
            <Link
              key={tab.key}
              to={tab.to}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex flex-col items-center gap-0.5 px-2"
            >
              <tab.icon
                className={cn(
                  'size-5',
                  isActive ? 'text-brand' : 'text-muted-foreground',
                )}
              />
              <span
                className={cn(
                  'text-[10px]',
                  isActive
                    ? 'font-semibold text-brand'
                    : 'text-muted-foreground',
                )}
              >
                {tab.label}
              </span>
              {tab.key === 'shop' && (cartItemCount ?? 0) > 0 && (
                <span className="absolute -top-0.5 right-0 flex size-4 items-center justify-center rounded-full bg-brand text-[9px] font-bold text-white">
                  {cartItemCount}
                </span>
              )}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
