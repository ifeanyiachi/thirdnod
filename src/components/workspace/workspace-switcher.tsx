import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Building2, ChevronDown, Plus } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Badge } from '@/components/ui/badge'
import { createWorkspace } from '@/lib/workspace.functions'

type WorkspaceItem = {
  id: string
  name: string
  slug: string
  logoUrl: string | null
  role: string | null
}

export function WorkspaceSwitcher({
  workspaces,
}: {
  workspaces: WorkspaceItem[]
}) {
  const navigate = useNavigate()
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [creating, setCreating] = useState(false)

  async function handleCreate() {
    if (!newName.trim()) return
    setCreating(true)
    try {
      const result = await createWorkspace({ data: { name: newName.trim() } })
      setNewName('')
      setShowCreate(false)
      navigate({
        to: '/workspace/$slug/dashboard',
        params: { slug: result.workspace.slug },
      })
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create workspace')
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="space-y-2">
      <DropdownMenu>
        <DropdownMenuTrigger className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-body text-sidebar-foreground transition-colors hover:bg-sidebar-accent hover:text-sidebar-primary">
          <Building2 className="size-4 shrink-0" />
          <span className="flex-1 text-left">Workspaces</span>
          {workspaces.length > 0 && (
            <Badge variant="count" shape="pill">
              {workspaces.length}
            </Badge>
          )}
          <ChevronDown className="size-3.5 shrink-0" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {workspaces.map((ws) => (
            <DropdownMenuItem
              key={ws.id}
              onClick={() =>
                navigate({
                  to: '/workspace/$slug/dashboard',
                  params: { slug: ws.slug },
                })
              }
              className="flex items-center gap-2.5"
            >
              {ws.logoUrl ? (
                <img
                  src={ws.logoUrl}
                  alt=""
                  className="size-5 shrink-0 rounded object-cover"
                />
              ) : (
                <span className="flex size-5 shrink-0 items-center justify-center rounded bg-brand/10 text-micro font-bold text-brand-strong">
                  {ws.name.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="truncate">{ws.name}</span>
            </DropdownMenuItem>
          ))}
          {workspaces.length === 0 && (
            <p className="px-2 py-1.5 text-caption text-muted-foreground">
              No workspaces yet
            </p>
          )}
          <DropdownMenuItem
            onClick={() => setShowCreate(true)}
            className="gap-2 text-muted-foreground"
          >
            <Plus className="size-4" />
            Create workspace
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {showCreate && (
        <div className="rounded-lg border border-border bg-card p-3">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Workspace name"
            className="w-full rounded-md border border-border bg-transparent px-2.5 py-1.5 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border"
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCreate()
              if (e.key === 'Escape') {
                setShowCreate(false)
                setNewName('')
              }
            }}
            autoFocus
          />
          <div className="mt-2 flex gap-2">
            <button
              onClick={handleCreate}
              disabled={creating || !newName.trim()}
              className="rounded-md bg-brand px-3 py-1 text-caption font-medium text-white transition-colors hover:bg-brand/90 disabled:opacity-50"
            >
              {creating ? 'Creating…' : 'Create'}
            </button>
            <button
              onClick={() => {
                setShowCreate(false)
                setNewName('')
              }}
              className="rounded-md px-3 py-1 text-caption font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
