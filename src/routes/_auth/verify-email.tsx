import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { sendVerificationEmail, verifyEmail } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

export const Route = createFileRoute('/_auth/verify-email')({
  validateSearch: (search: Record<string, unknown>) => {
    const raw = (search.callbackURL as string) || '/nods'
    const callbackURL = raw.startsWith('/') && !raw.startsWith('//') ? raw : '/nods'
    return { token: (search.token as string) || '', callbackURL }
  },
  component: VerifyEmailPage,
})

function VerifyEmailPage() {
  const { token, callbackURL } = Route.useSearch()
  const [status, setStatus] = useState<'idle' | 'verifying' | 'success' | 'error'>('idle')
  const [error, setError] = useState('')

  // Token present: verify it automatically
  useEffect(() => {
    if (!token) return

    setStatus('verifying')

    verifyEmail(
      { query: { token } },
      {
        onSuccess: () => {
          setStatus('success')
          setTimeout(() => {
            window.location.replace(callbackURL)
          }, 2000)
        },
        onError: (ctx) => {
          setError(ctx.error.message)
          setStatus('error')
        },
      },
    )
  }, [token, callbackURL])

  // No token: show "check your email" message
  if (!token) {
    return <CheckYourEmailView />
  }

  if (status === 'verifying') {
    return (
      <>
        <div className="mb-8 text-center">
          <h1 className="font-heading text-lg font-normal tracking-tight">Thirdnod</h1>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Verifying your email</CardTitle>
            <CardDescription>
              Please wait while we verify your email address...
            </CardDescription>
          </CardHeader>
        </Card>
      </>
    )
  }

  if (status === 'success') {
    return (
      <>
        <div className="mb-8 text-center">
          <h1 className="font-heading text-lg font-normal tracking-tight">Thirdnod</h1>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Email verified!</CardTitle>
            <CardDescription>
              Your email has been verified. Redirecting you to your dashboard...
            </CardDescription>
          </CardHeader>
          <CardContent>
            <a href={callbackURL}>
              <Button variant="outline" className="w-full">
                Go to dashboard
              </Button>
            </a>
          </CardContent>
        </Card>
      </>
    )
  }

  // Error state
  return (
    <>
      <div className="mb-8 text-center">
        <h1 className="font-heading text-lg font-normal tracking-tight">Thirdnod</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Verification failed</CardTitle>
          <CardDescription>
            {error || 'This verification link is invalid or has expired.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ResendVerificationForm callbackURL={callbackURL} />
        </CardContent>
      </Card>
    </>
  )
}

function CheckYourEmailView() {
  const { callbackURL } = Route.useSearch()

  return (
    <>
      <div className="mb-8 text-center">
        <h1 className="font-heading text-lg font-normal tracking-tight">Thirdnod</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Check your email</CardTitle>
          <CardDescription>
            We sent you a verification link. Please check your inbox and click
            the link to verify your email address.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <ResendVerificationForm callbackURL={callbackURL} />
          <p className="text-center text-xs text-muted-foreground">
            <Link
              to="/login"
              className="font-medium text-foreground hover:underline"
            >
              Back to sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </>
  )
}

function ResendVerificationForm({ callbackURL }: { callbackURL: string }) {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  async function handleResend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)

    await sendVerificationEmail(
      { email, callbackURL },
      {
        onSuccess: () => {
          setSent(true)
          setLoading(false)
        },
        onError: (ctx) => {
          setError(ctx.error.message)
          setLoading(false)
        },
      },
    )
  }

  if (sent) {
    return (
      <div className="rounded-sm bg-brand/10 px-3 py-2 text-center text-xs text-brand">
        Verification email sent! Check your inbox.
      </div>
    )
  }

  return (
    <form onSubmit={handleResend} className="grid gap-4">
      {error && (
        <div className="rounded-sm bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </div>
      )}
      <div className="grid gap-1.5">
        <label htmlFor="resend-email" className="text-sm font-medium text-foreground">Email</label>
        <input
          id="resend-email"
          type="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className={inputClass}
        />
      </div>
      <Button type="submit" disabled={loading}>
        {loading ? 'Sending...' : 'Resend verification email'}
      </Button>
    </form>
  )
}
