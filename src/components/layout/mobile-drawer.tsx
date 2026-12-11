import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { Bell, Check, Copy, Globe, Heart, LogOut, Settings, User } from 'lucide-react'
import { Sheet, SheetContent, SheetHeader } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { WorkspaceSwitcher } from '@/components/workspace/workspace-switcher'
import { signOut } from '@/lib/auth-client'

export function MobileDrawer({
  open,
  onOpenChange,
  profileUrl,
  userName,
  userImage,
  workspaces,
  wishlistEnabled,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  profileUrl: string
  userName: string
  userImage?: string | null
  wishlistEnabled?: boolean
  workspaces?: Array<{
    id: string
    name: string
    slug: string
    logoUrl: string | null
    role: string | null
  }>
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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" onClose={() => onOpenChange(false)} aria-label="Navigation menu">
        <SheetHeader>
          <div className="flex items-center gap-3">
            {userImage ? (
              <img
                src={userImage}
                alt=""
                className="h-10 w-10 rounded-full object-cover ring-1 ring-border"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted ring-1 ring-border">
                <User className="size-5 text-muted-foreground" />
              </div>
            )}
            <span className="text-body font-semibold text-foreground">
              {userName}
            </span>
          </div>
        </SheetHeader>

        <div className="flex flex-1 flex-col overflow-y-auto px-5 pt-4">
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="mb-2 flex items-center gap-2 overflow-hidden rounded-md border border-border bg-background px-2.5 py-1.5">
              <span className="flex-1 truncate text-micro text-muted-foreground">
                {origin}{profileUrl}
              </span>
            </div>
            <Button
              variant="brand"
              className="h-8 w-full gap-1.5 text-caption font-medium"
              onClick={handleCopy}
            >
              {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
              {copied ? 'Link copied!' : 'Copy profile link'}
            </Button>
            <p className="mt-2 text-micro leading-snug text-muted-foreground">
              Share this link so others can thank you
            </p>
          </div>

          {workspaces && (
            <div className="mt-4">
              <WorkspaceSwitcher workspaces={workspaces} />
            </div>
          )}

          <div className="mt-4 space-y-1">
            {wishlistEnabled && (
              <Link
                to="/wishlist"
                onClick={() => onOpenChange(false)}
                className="flex items-center gap-3 rounded-md px-2 py-2.5 text-body text-foreground transition-colors hover:bg-muted"
              >
                <Heart className="size-4" />
                Wishlist
              </Link>
            )}
            <Link
              to="/wall"
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-3 rounded-md px-2 py-2.5 text-body text-foreground transition-colors hover:bg-muted"
            >
              <Globe className="size-4" />
              Public wall
            </Link>
            <Link
              to="/settings"
              search={{ tab: 'profile' }}
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-3 rounded-md px-2 py-2.5 text-body text-foreground transition-colors hover:bg-muted"
            >
              <Settings className="size-4" />
              Settings
            </Link>
            <Link
              to="/settings"
              search={{ tab: 'notifications' }}
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-3 rounded-md px-2 py-2.5 text-body text-foreground transition-colors hover:bg-muted"
            >
              <Bell className="size-4" />
              Notifications
            </Link>
          </div>

          <div className="mt-auto border-t border-border pt-4 pb-4">
            <button
              type="button"
              onClick={() => {
                signOut().then(() => {
                  window.location.href = '/login'
                })
              }}
              className="flex w-full items-center gap-3 rounded-md px-2 py-2.5 text-body text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <LogOut className="size-4" />
              Log out
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
