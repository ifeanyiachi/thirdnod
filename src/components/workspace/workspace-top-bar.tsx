import { Link } from '@tanstack/react-router'
import { Send } from 'lucide-react'

export function WorkspaceTopBar({
  workspace,
  userName,
  userImage,
  userEmail,
}: {
  workspace: { name: string; slug: string }
  userName?: string | null
  userImage?: string | null
  userEmail: string
}) {
  const initial = (userName ?? userEmail).charAt(0).toUpperCase()

  return (
    <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-card/60 px-6">
      <p className="text-[13px] font-medium text-muted-foreground">
        {workspace.name}
      </p>

      <div className="flex items-center gap-3">
        <Link
          to="/workspace/$slug/nods/new"
          params={{ slug: workspace.slug }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-all hover:shadow-md hover:brightness-110"
        >
          <Send className="size-3" />
          Send Nod
        </Link>

        <div className="h-5 w-px bg-border" />

        <Link
          to="/nods"
          className="group flex items-center gap-2"
        >
          {userImage ? (
            <img
              src={userImage}
              alt={userName ?? ''}
              className="size-8 rounded-full object-cover ring-2 ring-border transition-all group-hover:ring-brand/30"
            />
          ) : (
            <span className="flex size-8 items-center justify-center rounded-full bg-muted text-[11px] font-bold text-muted-foreground ring-2 ring-border transition-all group-hover:ring-brand/30">
              {initial}
            </span>
          )}
        </Link>
      </div>
    </header>
  )
}
