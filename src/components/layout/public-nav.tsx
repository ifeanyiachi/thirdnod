import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, X } from 'lucide-react'
import { useSession } from '@/lib/auth-client'
import { cn } from '@/lib/utils'
import { LogoMark, LogoWordmark } from '@/components/brand/logo'

type PublicNavProps = {
  activePage?: 'wall' | 'about' | 'teams' | 'contact'
  /** Float as a rounded pill over the page's first section (the home hero). */
  floating?: boolean
}

const NAV_LINKS: { label: string; href: string; key: NonNullable<PublicNavProps['activePage']>; soon?: boolean }[] = [
  { label: 'Public wall of gratitude', href: '/wall', key: 'wall' },
  { label: 'About us', href: '/about', key: 'about' },
  // Not built yet: shown as a label, not a link.
  { label: 'Thirdnod for Teams', href: '/teams', key: 'teams', soon: true },
]

/** A menu item that isn't available yet: plain text with a "Coming soon" badge. */
function SoonItem({ label, className }: { label: string; className?: string }) {
  return (
    <span aria-disabled="true" className={cn('inline-flex cursor-default items-center gap-2 text-muted-foreground', className)}>
      {label}
      <span className="rounded-full bg-muted px-2 py-0.5 text-micro font-semibold text-muted-foreground">Coming soon</span>
    </span>
  )
}

export function PublicNav({ activePage, floating }: PublicNavProps) {
  const { data: session } = useSession()
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <nav
      className={cn(
        floating
          ? 'absolute inset-x-0 top-0 z-30 px-4 pt-4 sm:px-10'
          : 'border-b-2 border-brand bg-white',
      )}
    >
      <div
        className={cn(
          'mx-auto flex max-w-6xl items-center justify-between',
          floating
            ? 'gap-4 rounded-full border border-brand-edge bg-white py-2 pl-2.5 pr-2 shadow-[0_18px_40px_-26px_rgba(194,85,58,0.55)]'
            : 'px-6 py-4',
        )}
      >
        {/* Logo */}
        <Link to="/" aria-label="thirdnod home" className="inline-flex items-center gap-2.5">
          {floating ? (
            <span className="flex size-10 items-center justify-center rounded-full bg-brand">
              <LogoMark className="h-5 bg-white" />
            </span>
          ) : (
            <LogoMark className="h-7" />
          )}
          <LogoWordmark className={floating ? 'h-[17px]' : 'h-[19px]'} />
        </Link>

        {/* Desktop links */}
        <div className={cn('hidden items-center md:flex', floating ? 'gap-1' : 'gap-6')}>
          {NAV_LINKS.map((link) =>
            link.soon ? (
              <SoonItem
                key={link.key}
                label={link.label}
                className={cn('text-body font-medium', floating && 'px-3.5 py-2 font-semibold')}
              />
            ) : (
              <Link
                key={link.key}
                to={link.href}
                className={cn(
                  'text-body font-medium transition-colors hover:text-foreground',
                  floating && 'rounded-full px-3.5 py-2 font-semibold hover:bg-brand-soft hover:text-brand-strong',
                  activePage === link.key
                    ? 'text-foreground'
                    : 'text-muted-foreground',
                )}
              >
                {link.label}
              </Link>
            ),
          )}
        </div>

        {/* Desktop CTA */}
        <div className="hidden md:block">
          {session?.user ? (
            <Link
              to="/nods"
              search={{ filter: undefined }}
              className="inline-flex items-center rounded-full bg-foreground px-5 py-2.5 text-body font-medium text-background transition-opacity hover:opacity-90"
            >
              Go to Dashboard
            </Link>
          ) : (
            <div className={cn('flex items-center', floating ? 'gap-2' : 'gap-5')}>
              <Link
                to="/login"
                className={cn(
                  'text-body font-medium text-muted-foreground transition-colors hover:text-foreground',
                  floating && 'rounded-full px-3.5 py-2 font-semibold hover:bg-background',
                )}
              >
                Log in
              </Link>
              <Link
                to="/nods/new"
                search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }}
                className="inline-flex items-center rounded-full bg-foreground px-5 py-2.5 text-body font-medium text-background transition-opacity hover:opacity-90"
              >
                Send a nod
              </Link>
            </div>
          )}
        </div>

        {/* Mobile hamburger */}
        <button
          type="button"
          onClick={() => setMobileOpen(!mobileOpen)}
          className="flex size-9 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-muted md:hidden"
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div
          className={cn(
            'px-6 pb-4 pt-2 md:hidden',
            floating
              ? 'mx-auto mt-2 max-w-6xl rounded-3xl border border-border bg-white shadow-lg'
              : 'border-t border-border',
          )}
        >
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) =>
              link.soon ? (
                <SoonItem key={link.key} label={link.label} className="px-3 py-2 text-body font-medium" />
              ) : (
                <Link
                  key={link.key}
                  to={link.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'rounded-lg px-3 py-2 text-body font-medium transition-colors hover:bg-muted',
                    activePage === link.key
                      ? 'text-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {link.label}
                </Link>
              ),
            )}
          </div>
          <div className="mt-3 border-t border-border pt-3">
            {session?.user ? (
              <Link
                to="/nods"
                search={{ filter: undefined }}
                onClick={() => setMobileOpen(false)}
                className="inline-flex w-full items-center justify-center rounded-full bg-foreground px-5 py-2.5 text-body font-medium text-background transition-opacity hover:opacity-90"
              >
                Go to Dashboard
              </Link>
            ) : (
              <div className="flex flex-col gap-2">
                <Link
                  to="/nods/new"
                  search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }}
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex w-full items-center justify-center rounded-full bg-foreground px-5 py-2.5 text-body font-medium text-background transition-opacity hover:opacity-90"
                >
                  Send a nod
                </Link>
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex w-full items-center justify-center rounded-full border border-border px-5 py-2.5 text-body font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Log in
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </nav>
  )
}
