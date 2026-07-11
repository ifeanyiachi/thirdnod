import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Building2, LogIn, UserPlus } from 'lucide-react'
import { getJoinLinkInfo, joinViaLink } from '@/lib/workspace-invites.functions'
import { getSession } from '@/lib/auth.functions'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/workspace-join/$token')({
  loader: async ({ params }) => {
    const [info, session] = await Promise.all([
      getJoinLinkInfo({ data: { token: params.token } }),
      getSession(),
    ])
    return { info, session }
  },
  component: WorkspaceJoinPage,
})

function WorkspaceJoinPage() {
  const { info, session } = Route.useLoaderData()
  const { token } = Route.useParams()
  const navigate = useNavigate()
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!info) {
    return (
      <CenteredCard>
        <div className="mx-auto flex size-14 items-center justify-center rounded-xl bg-muted">
          <Building2 className="size-7 text-muted-foreground/40" />
        </div>
        <h1 className="mt-4 font-heading text-lg font-normal text-foreground">
          Invalid Link
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This join link is invalid or has been disabled.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-full bg-brand px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand/90"
        >
          Go to Thirdnod
        </Link>
      </CenteredCard>
    )
  }

  if (!session) {
    return (
      <CenteredCard>
        <WorkspaceHeader info={info} />
        <p className="mt-4 text-sm text-muted-foreground">
          Sign in to join this workspace.
        </p>
        <Link
          to="/login"
          search={{ redirect: `/workspace-join/${token}` }}
          className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand/90"
        >
          <LogIn className="size-4" />
          Sign in to join
        </Link>
        <p className="mt-4 text-xs text-muted-foreground">
          Don&apos;t have an account?{' '}
          <Link
            to="/signup"
            search={{ redirect: `/workspace-join/${token}` }}
            className="font-medium text-foreground hover:underline"
          >
            Sign up
          </Link>
        </p>
      </CenteredCard>
    )
  }

  async function handleJoin() {
    setJoining(true)
    setError(null)
    try {
      const result = await joinViaLink({ data: { token } })
      navigate({
        to: '/workspace/$slug/dashboard',
        params: { slug: result.slug },
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join')
    } finally {
      setJoining(false)
    }
  }

  return (
    <CenteredCard>
      <WorkspaceHeader info={info} />
      <p className="mt-4 text-sm text-muted-foreground">
        You&apos;ll join as a{' '}
        <strong className="text-foreground">
          {(info.defaultJoinRole ?? 'member').replace('_', ' ')}
        </strong>
        .
      </p>

      {error && (
        <p className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <Button
        onClick={handleJoin}
        disabled={joining}
        className="mt-6 gap-1.5"
      >
        <UserPlus className="size-4" />
        {joining ? 'Joining…' : 'Join Workspace'}
      </Button>
    </CenteredCard>
  )
}

function CenteredCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-[#fef0ec] to-[#faf7f4] px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 text-center shadow-sm">
        {children}
      </div>
    </div>
  )
}

function WorkspaceHeader({
  info,
}: {
  info: { name: string; logoUrl: string | null }
}) {
  return (
    <>
      {info.logoUrl ? (
        <img
          src={info.logoUrl}
          alt=""
          className="mx-auto size-14 rounded-xl object-cover"
        />
      ) : (
        <span className="mx-auto flex size-14 items-center justify-center rounded-xl bg-brand/10">
          <Building2 className="size-7 text-brand" />
        </span>
      )}
      <h1 className="mt-4 font-heading text-lg font-normal text-foreground">
        Join {info.name}
      </h1>
    </>
  )
}
