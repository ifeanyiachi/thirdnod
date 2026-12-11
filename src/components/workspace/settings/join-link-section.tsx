import { useRouter } from '@tanstack/react-router'
import { useState } from 'react'
import { Copy, Check, RefreshCw, Link2 } from 'lucide-react'
import {
  toggleJoinLink,
  generateJoinLink,
} from '@/lib/workspace-invites.functions'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { inputClass, type WorkspaceCtx } from './types'

export function JoinLinkSection({ workspace }: { workspace: WorkspaceCtx }) {
  const router = useRouter()
  const [toggling, setToggling] = useState(false)
  const [regenerating, setRegenerating] = useState(false)
  const [copied, setCopied] = useState(false)

  const enabled = workspace.joinLinkEnabled ?? false
  const token = workspace.joinLinkToken
  const appUrl = typeof window !== 'undefined' ? window.location.origin : ''
  const joinUrl = token ? `${appUrl}/workspace-join/${token}` : ''

  async function handleToggle() {
    setToggling(true)
    try {
      await toggleJoinLink({
        data: { slug: workspace.slug, enabled: !enabled },
      })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setToggling(false)
    }
  }

  async function handleRegenerate() {
    setRegenerating(true)
    try {
      await generateJoinLink({ data: { slug: workspace.slug } })
      router.invalidate()
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to regenerate')
    } finally {
      setRegenerating(false)
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(joinUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-body font-semibold text-foreground">
            <Link2 className="size-4" />
            Join Link
          </h2>
          <p className="mt-1 text-caption text-muted-foreground">
            Share a link so anyone can join this workspace.
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={() => handleToggle()}
          disabled={toggling}
        />
      </div>

      {enabled && token && (
        <div className="mt-4 space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={joinUrl}
              readOnly
              className={cn(inputClass, 'flex-1 text-caption')}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={handleCopy}
              className="shrink-0 gap-1"
            >
              {copied ? (
                <Check className="size-3.5" />
              ) : (
                <Copy className="size-3.5" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleRegenerate}
              disabled={regenerating}
              className="gap-1"
            >
              <RefreshCw
                className={cn('size-3.5', regenerating && 'animate-spin')}
              />
              {regenerating ? 'Regenerating...' : 'Regenerate Link'}
            </Button>
            <p className="text-micro text-muted-foreground">
              New members join as{' '}
              <strong>
                {(workspace.defaultJoinRole ?? 'member').replace('_', ' ')}
              </strong>
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
