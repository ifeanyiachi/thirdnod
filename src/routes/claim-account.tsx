import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { Building2, Lock } from 'lucide-react'
import {
  validateClaimToken,
  claimAccount,
} from '@/lib/workspace-provision.functions'
import { signIn } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export const Route = createFileRoute('/claim-account')({
  validateSearch: (search: Record<string, unknown>) => ({
    token: (search.token as string) || '',
  }),
  loaderDeps: ({ search }) => ({ token: search.token }),
  loader: async ({ deps }) => {
    if (!deps.token) return { claim: null }
    const claim = await validateClaimToken({ data: { token: deps.token } })
    return { claim }
  },
  component: ClaimAccountPage,
})

function ClaimAccountPage() {
  const { claim } = Route.useLoaderData()
  const { token } = Route.useSearch()
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!claim) {
    return (
      <CenteredCard>
        <Lock className="mx-auto size-10 text-muted-foreground/40" />
        <h1 className="mt-4 font-heading text-lg font-normal text-foreground">
          Invalid Link
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          This setup link is invalid, expired, or has already been used.
        </p>
        <Link
          to="/login"
          className="mt-6 inline-block rounded-full bg-brand px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand/90"
        >
          Go to Sign In
        </Link>
      </CenteredCard>
    )
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)

    if (password !== confirmPassword) {
      setError('Passwords do not match')
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    if (
      !/[A-Z]/.test(password) ||
      !/[a-z]/.test(password) ||
      !/\d/.test(password)
    ) {
      setError('Password must include uppercase, lowercase, and a number')
      return
    }

    setSubmitting(true)

    try {
      const result = await claimAccount({ data: { token, password } })

      await signIn.email(
        { email: result.email, password },
        {
          onSuccess: () => {
            window.location.href = result.workspaceSlug
              ? `/workspace/${result.workspaceSlug}/dashboard`
              : '/nods'
          },
          onError: () => {
            setError(
              'Account set up successfully but sign-in failed. Try signing in manually.',
            )
            setSubmitting(false)
          },
        },
      )
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to set up account',
      )
      setSubmitting(false)
    }
  }

  return (
    <CenteredCard>
      {claim.workspaceLogo ? (
        <img
          src={claim.workspaceLogo}
          alt=""
          className="mx-auto size-14 rounded-xl object-cover"
        />
      ) : (
        <span className="mx-auto flex size-14 items-center justify-center rounded-xl bg-brand/10">
          <Building2 className="size-7 text-brand" />
        </span>
      )}
      <h1 className="mt-4 font-heading text-lg font-normal text-foreground">
        Set up your account
      </h1>
      {claim.workspaceName && (
        <p className="mt-1 text-sm text-muted-foreground">
          Welcome to {claim.workspaceName}, {claim.userName}!
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-6 text-left">
        {error && (
          <div className="mb-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <label
              htmlFor="password"
              className="text-sm font-medium text-foreground"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              className={inputClass}
            />
          </div>
          <div className="grid gap-1.5">
            <label
              htmlFor="confirmPassword"
              className="text-sm font-medium text-foreground"
            >
              Confirm password
            </label>
            <input
              id="confirmPassword"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              minLength={8}
              autoComplete="new-password"
              className={inputClass}
            />
          </div>
          <Button type="submit" disabled={submitting} className="w-full">
            {submitting ? 'Setting up…' : 'Set up account'}
          </Button>
        </div>
      </form>

      <p className="mt-4 text-xs text-muted-foreground">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-medium text-foreground hover:underline"
        >
          Sign in
        </Link>
      </p>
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
