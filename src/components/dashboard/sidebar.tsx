import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import {
  BookUser,
  Check,
  Copy,
  Grid2X2,
  Heart,
  ShoppingBag,
  Users,
  Globe,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { WorkspaceSwitcher } from '@/components/workspace/workspace-switcher'

export type NoteFilter = 'all' | 'sent' | 'drafts' | 'received' | 'archived'

export function DashboardSidebar({
  activePage,
  profileUrl,
  cartItemCount,
  workspaces,
  wishlistEnabled,
}: {
  activePage: 'dashboard' | 'nods' | 'shop' | 'groups' | 'contacts' | 'wishlist'
  profileUrl: string
  cartItemCount?: number
  workspaces?: Array<{ id: string; name: string; slug: string; logoUrl: string | null; role: string | null }>
  wishlistEnabled?: boolean
}) {
  const [copied, setCopied] = useState(false)
  const [origin, setOrigin] = useState('')

  useEffect(() => {
    setOrigin(window.location.origin)
  }, [])

  function handleCopy() {
    navigator.clipboard.writeText(`${window.location.origin}${profileUrl}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <aside className="flex w-64 shrink-0 flex-col bg-sidebar px-4 py-7">
      <Link
        to="/nods"
                className="mb-6 px-2 font-heading text-[19px] text-sidebar-primary"
      >
        thirdnod
      </Link>

      <nav className="flex flex-1 flex-col">
        <Link
          to="/nods"
                    className={cn(
            'mb-1 flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary',
            activePage === 'nods'
              ? 'bg-sidebar-accent font-medium text-sidebar-primary'
              : 'text-sidebar-foreground',
          )}
        >
          <Grid2X2 className="size-4" />
          <span className="font-semibold">Nods</span>
        </Link>

        <Link
          to="/shop"
          className={cn(
            'flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary',
            activePage === 'shop'
              ? 'bg-sidebar-accent font-medium text-sidebar-primary'
              : 'text-sidebar-foreground',
          )}
        >
          <ShoppingBag className="size-4" />
          <span className="font-medium">Shop</span>
          {(cartItemCount ?? 0) > 0 && (
            <span className="ml-auto flex size-5 items-center justify-center rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: 'var(--brand)' }}>
              {cartItemCount}
            </span>
          )}
        </Link>


        <Link
          to="/contacts"
          className={cn(
            'flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary',
            activePage === 'contacts'
              ? 'bg-sidebar-accent font-medium text-sidebar-primary'
              : 'text-sidebar-foreground',
          )}
        >
          <BookUser className="size-4" />
          <span className="font-medium">Contacts</span>
        </Link>

        <Link
          to="/groups"
          className={cn(
            'flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary',
            activePage === 'groups'
              ? 'bg-sidebar-accent font-medium text-sidebar-primary'
              : 'text-sidebar-foreground',
          )}
        >
          <Users className="size-4" />
          <span className="font-medium">Group cards</span>
        </Link>

        {wishlistEnabled && (
          <Link
            to="/wishlist"
            className={cn(
              'flex items-center gap-2 rounded-md px-2 py-2 text-sm transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary',
              activePage === 'wishlist'
                ? 'bg-sidebar-accent font-medium text-sidebar-primary'
                : 'text-sidebar-foreground',
            )}
          >
            <Heart className="size-4" />
            <span className="font-medium">Wishlist</span>
          </Link>
        )}

        <Link
          to="/wall"
          className="flex items-center gap-2 rounded-md px-2 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary"
        >
          <Globe className="size-4" />
          <span className="font-medium">Public wall</span>
        </Link>
      </nav>

      <div className="mt-auto space-y-4">
        {workspaces && <WorkspaceSwitcher workspaces={workspaces} />}

        <div className="rounded-xl border border-sidebar-border bg-[var(--sidebar-card-bg)] p-3">
          <div className="mb-2 flex items-center gap-2 overflow-hidden rounded-md border border-sidebar-border bg-[rgba(255,255,255,0.05)] px-2.5 py-1.5">
            <span className="flex-1 truncate text-[11px] text-sidebar-foreground">
              {origin}{profileUrl}
            </span>
          </div>
          <Button
            variant="brand"
            className="h-8 w-full gap-1.5 text-xs font-medium"
            onClick={handleCopy}
          >
            {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
            {copied ? 'Link copied!' : 'Copy profile link'}
          </Button>
          <p className="mt-2 text-[11px] leading-snug text-sidebar-foreground">
            Share this link so others can thank you for your deeds
          </p>
        </div>
      </div>
    </aside>
  )
}
