import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Building2, Check, X } from 'lucide-react'
import {
  getWorkspaceInviteByToken,
  acceptInvitation,
  declineInvitation,
} from '@/lib/workspace-invites.functions'
import { getSession } from '@/lib/auth.functions'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/workspace-invite/$token')({
  loader: async ({ params }) => {
    const [invite, session] = await Promise.all([
      getWorkspaceInviteByToken({ data: { token: params.token } }),
      getSession(),
    ])
    return { invite, session }
  },
  component: WorkspaceInvitePage,
})

function WorkspaceInvitePage() {
  const { invite, session } = Route.useLoaderData()
  const { token } = Route.useParams()
  const navigate = useNavigate()
  const [accepting, setAccepting] = useState(false)
  const [declining, setDeclining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!invite) {
    return (
      <CenteredCard>
        <X className="mx-auto size-10 text-muted-foreground/40" />
        <h1 className="mt-4 font-heading text-lg font-normal text-foreground">
          Invalid Invitation
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This invitation link is invalid or has already been used.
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

  if (invite.status !== 'pending') {
    return (
      <CenteredCard>
        <X className="mx-auto size-10 text-muted-foreground/40" />
        <h1 className="mt-4 font-heading text-lg font-normal text-foreground">
          Invitation {invite.status === 'expired' ? 'Expired' : 'Already Used'}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {invite.status === 'expired'
            ? 'This invitation has expired. Ask the workspace admin to send a new one.'
            : `This invitation has already been ${invite.status}.`}
        </p>
        <Link
          to="/nods"
          className="mt-6 inline-block rounded-full bg-brand px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand/90"
        >
          Go to Nods
        </Link>
      </CenteredCard>
    )
  }

  if (!session) {
    return (
      <CenteredCard>
        <InviteHeader invite={invite} />
        <p className="mt-4 text-sm text-muted-foreground">
          Sign in to accept this invitation.
        </p>
        <Link
          to="/login"
          search={{ redirect: `/workspace-invite/${token}` }}
          className="mt-6 inline-block rounded-full bg-brand px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand/90"
        >
          Sign in to accept
        </Link>
        <p className="mt-4 text-xs text-muted-foreground">
          Don&apos;t have an account?{' '}
          <Link
            to="/signup"
            search={{ redirect: `/workspace-invite/${token}` }}
            className="font-medium text-foreground hover:underline"
          >
            Sign up
          </Link>
        </p>
      </CenteredCard>
    )
  }

  if (session.user.email !== invite.email) {
    return (
      <CenteredCard>
        <InviteHeader invite={invite} />
        <div className="mt-4 rounded-lg bg-destructive/10 px-4 py-3">
          <p className="text-sm text-destructive">
            This invitation was sent to <strong>{invite.email}</strong>, but
            you&apos;re signed in as <strong>{session.user.email}</strong>.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Sign in with the invited email address to accept.
          </p>
        </div>
      </CenteredCard>
    )
  }

  async function handleAccept() {
    setAccepting(true)
    setError(null)
    try {
      const result = await acceptInvitation({ data: { token } })
      navigate({ to: `/workspace/${result.workspaceSlug}/dashboard` })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to accept')
    } finally {
      setAccepting(false)
    }
  }

  async function handleDecline() {
    setDeclining(true)
    setError(null)
    try {
      await declineInvitation({ data: { token } })
      navigate({ to: '/nods' })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to decline')
    } finally {
      setDeclining(false)
    }
  }

  return (
    <CenteredCard>
      <InviteHeader invite={invite} />
      <p className="mt-4 text-sm text-muted-foreground">
        You&apos;ll join as a{' '}
        <strong className="text-foreground">
          {(invite.role ?? 'member').replace('_', ' ')}
        </strong>
        .
      </p>

      {error && (
        <p className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="mt-6 flex gap-3">
        <Button
          onClick={handleAccept}
          disabled={accepting || declining}
          className="gap-1.5"
        >
          <Check className="size-4" />
          {accepting ? 'Accepting…' : 'Accept'}
        </Button>
        <Button
          variant="outline"
          onClick={handleDecline}
          disabled={accepting || declining}
        >
          {declining ? 'Declining…' : 'Decline'}
        </Button>
      </div>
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

function InviteHeader({
  invite,
}: {
  invite: {
    workspaceName: string
    workspaceLogo: string | null
    inviterName: string | null
  }
}) {
  return (
    <>
      {invite.workspaceLogo ? (
        <img
          src={invite.workspaceLogo}
          alt=""
          className="mx-auto size-14 rounded-xl object-cover"
        />
      ) : (
        <span className="mx-auto flex size-14 items-center justify-center rounded-xl bg-brand/10">
          <Building2 className="size-7 text-brand" />
        </span>
      )}
      <h1 className="mt-4 font-heading text-lg font-normal text-foreground">
        Join {invite.workspaceName}
      </h1>
      {invite.inviterName && (
        <p className="mt-1 text-sm text-muted-foreground">
          Invited by {invite.inviterName}
        </p>
      )}
    </>
  )
}
