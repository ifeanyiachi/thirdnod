import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Menu, X } from 'lucide-react'
import { useSession } from '@/lib/auth-client'
import { cn } from '@/lib/utils'

type PublicNavProps = {
  activePage?: 'wall' | 'about' | 'teams' | 'contact'
}

const NAV_LINKS = [
  { label: 'Public wall of gratitude', href: '/wall', key: 'wall' as const },
  { label: 'About us', href: '/about', key: 'about' as const },
  { label: 'Thirdnod for Teams', href: '/teams', key: 'teams' as const },
  { label: 'Contact us', href: '/contact', key: 'contact' as const },
]

export function PublicNav({ activePage }: PublicNavProps) {
  const { data: session } = useSession()
  const [mobileOpen, setMobileOpen] = useState(false)

  return (
    <nav className="border-b-2 border-brand bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        {/* Logo */}
        <Link
          to="/"
          className="text-title-sm font-bold text-foreground"
        >
          thirdnod
        </Link>

        {/* Desktop links */}
        <div className="hidden items-center gap-6 md:flex">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.key}
              to={link.href}
              className={cn(
                'text-body font-medium transition-colors hover:text-foreground',
                activePage === link.key
                  ? 'text-foreground'
                  : 'text-muted-foreground',
              )}
            >
              {link.label}
            </Link>
          ))}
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
            <div className="flex items-center gap-5">
              <Link
                to="/login"
                className="text-body font-medium text-muted-foreground transition-colors hover:text-foreground"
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
        <div className="border-t border-border px-6 pb-4 pt-2 md:hidden">
          <div className="flex flex-col gap-1">
            {NAV_LINKS.map((link) => (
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
            ))}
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
