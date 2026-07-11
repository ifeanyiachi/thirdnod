import { Link } from '@tanstack/react-router'
import { Bell, LogOut, Settings, Wallet } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { signOut } from '@/lib/auth-client'
import { formatPrice } from '@/lib/utils'

export function TopBar({
  userName,
  userImage,
  walletBalance,
  pageTitle,
  pageDescription,
}: {
  userName: string
  userImage?: string | null
  walletBalance?: number | null
  pageTitle?: string
  pageDescription?: string
}) {
  return (
    <header className="hidden min-h-14 shrink-0 items-center gap-4 border-b border-border bg-background px-6 py-2 md:flex">
      {pageTitle && (
        <div className="mr-auto min-w-0">
          <h1 className="truncate font-heading text-2xl font-normal tracking-tight text-foreground">
            {pageTitle}
          </h1>
          {pageDescription && (
            <p className="truncate text-xs text-muted-foreground">
              {pageDescription}
            </p>
          )}
        </div>
      )}

      <Link
        to="/wallet"
        className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-sm transition-colors hover:bg-muted"
      >
        <Wallet className="size-4 text-brand" />
        <span className="font-medium text-foreground">
          {walletBalance != null ? formatPrice(walletBalance, 'NGN') : '₦0'}
        </span>
      </Link>

      <button
        type="button"
        aria-label="Notifications"
        className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <Bell className="size-4" />
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger className="flex items-center gap-2 rounded-md p-1 transition-colors hover:bg-muted">
          <Avatar src={userImage} name={userName} size="sm" ring />
          <span className="text-sm font-medium text-foreground">{userName}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="bottom" className="w-44">
          <DropdownMenuItem
            render={<Link to="/settings" search={{ tab: 'profile' }} />}
          >
            <Settings className="size-4" />
            Settings
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => {
              signOut().then(() => {
                window.location.href = '/login'
              })
            }}
          >
            <LogOut className="size-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  )
}
