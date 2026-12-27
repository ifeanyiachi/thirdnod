import { Link } from '@tanstack/react-router'
import { Plus } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Logo } from '@/components/brand/logo'

export function MobileHeader({
  userName,
  userImage,
  onAvatarClick,
}: {
  userName: string
  userImage?: string | null
  onAvatarClick: () => void
}) {
  return (
    <header className="fixed top-0 left-0 right-0 z-40 flex h-14 items-center justify-between border-b border-border bg-background px-4 md:hidden">
      <Link
        to="/nods"
        className="flex h-11 items-center"
      >
        <Logo />
      </Link>

      <div className="flex items-center gap-2">
        <Link
          to="/nods/new"
          search={{ draftId: undefined, fromCart: undefined, recipientName: undefined, recipientEmail: undefined }}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-brand text-brand-foreground"
        >
          <Plus className="size-4" />
        </Link>

        <button
          type="button"
          onClick={onAvatarClick}
          className="flex items-center rounded-full"
        >
          <Avatar src={userImage} name={userName} size="md" ring />
        </button>
      </div>
    </header>
  )
}
