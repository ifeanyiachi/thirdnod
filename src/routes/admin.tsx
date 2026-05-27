import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import { LayoutDashboard, Palette, Settings, Users, ShoppingBag, Tag, Truck, MapPin } from 'lucide-react'
import { getAdminSession } from '@/lib/admin.functions'

export const Route = createFileRoute('/admin')({
  beforeLoad: async ({ location }) => {
    const adminSession = await getAdminSession()
    if (!adminSession) {
      throw redirect({ to: '/login', search: { redirect: location.href } })
    }
    return { user: adminSession.user }
  },
  component: AdminLayout,
})

type AdminRoute =
  | '/admin/dashboard'
  | '/admin/content'
  | '/admin/shop/products'
  | '/admin/shop/categories'
  | '/admin/shop/vendors'
  | '/admin/shop/shipping'

type NavLink = { label: string; icon: LucideIcon; to: AdminRoute }
type NavDisabled = { label: string; icon: LucideIcon; disabled: true }
type NavItem = NavLink | NavDisabled

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: 'Overview',
    items: [
      { label: 'Dashboard', to: '/admin/dashboard', icon: LayoutDashboard },
    ],
  },
  {
    section: 'Manage',
    items: [{ label: 'Users', icon: Users, disabled: true }],
  },
  {
    section: 'Shop',
    items: [
      { label: 'Products', to: '/admin/shop/products', icon: ShoppingBag },
      { label: 'Categories', to: '/admin/shop/categories', icon: Tag },
      { label: 'Vendors', to: '/admin/shop/vendors', icon: Truck },
      { label: 'Shipping', to: '/admin/shop/shipping', icon: MapPin },
    ],
  },
  {
    section: 'Content',
    items: [{ label: 'Customization', to: '/admin/content', icon: Palette }],
  },
  {
    section: 'System',
    items: [{ label: 'Configuration', icon: Settings, disabled: true }],
  },
]

function AdminLayout() {
  const { user } = Route.useRouteContext()

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <aside className="flex w-56 shrink-0 flex-col border-r border-border">
        <div className="flex h-14 shrink-0 items-center px-5">
          <Link to="/admin/dashboard" className="text-[15px] font-bold tracking-tight">
            <span style={{ color: 'oklch(0.61 0.17 25)' }}>joynotes</span>
            <span className="ml-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              admin
            </span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-2">
          {NAV.map((group) => (
            <div key={group.section} className="mb-4">
              <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {group.section}
              </p>
              {group.items.map((item) =>
                'disabled' in item ? (
                  <span
                    key={item.label}
                    className="flex cursor-not-allowed items-center gap-2.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground/40"
                  >
                    <item.icon className="size-4 shrink-0" />
                    {item.label}
                  </span>
                ) : (
                  <Link
                    key={item.label}
                    to={item.to}
                    activeProps={{ className: 'bg-muted font-medium text-foreground' }}
                    inactiveProps={{ className: 'text-muted-foreground hover:bg-muted/60 hover:text-foreground' }}
                    className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors"
                  >
                    <item.icon className="size-4 shrink-0" />
                    {item.label}
                  </Link>
                ),
              )}
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-border px-4 py-3">
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
          <p className="text-[10px] font-medium capitalize text-muted-foreground/60">
            {user.adminRole.replace('_', ' ')}
          </p>
        </div>
      </aside>

      <main className="flex flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
