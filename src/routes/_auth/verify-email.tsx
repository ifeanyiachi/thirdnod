import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { sendVerificationEmail, verifyEmail } from '@/lib/auth-client'
import {
  AuthSplit,
  FormError,
  authButtonClass,
  authInputClass,
  authLabelClass,
  authLinkClass,
} from '@/components/auth/auth-form'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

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

  // 'idle' is the render before the effect starts, including on the server.
  if (status === 'idle' || status === 'verifying') {
    return (
      <AuthSplit
        art="bud"
        title="Verifying your email"
        description="Please wait while we verify your email address…"
      />
    )
  }

  if (status === 'success') {
    return (
      <AuthSplit
        art="bouquet"
        title="Email verified!"
        description="Your email has been verified. Redirecting you to your dashboard…"
      >
        <a href={callbackURL} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), authButtonClass, 'bg-card')}>
          Go to dashboard
        </a>
      </AuthSplit>
    )
  }

  // Error state
  return (
    <AuthSplit
      art="wilted"
      title="Verification failed"
      description={error || 'This verification link is invalid or has expired.'}
    >
      <ResendVerificationForm callbackURL={callbackURL} />
    </AuthSplit>
  )
}

function CheckYourEmailView() {
  const { callbackURL } = Route.useSearch()

  return (
    <AuthSplit
      art="bud"
      title="Check your email"
      description="We sent you a verification link. Please check your inbox and click the link to verify your email address."
    >
      <ResendVerificationForm callbackURL={callbackURL} />
      <p className="text-body">
        <Link to="/login" className={cn('inline-block py-2.5', authLinkClass)}>
          Back to sign in
        </Link>
      </p>
    </AuthSplit>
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
      <p role="status" className="rounded-lg bg-success-soft px-3.5 py-2.5 text-body text-success-strong">
        Verification email sent! Check your inbox.
      </p>
    )
  }

  return (
    <form onSubmit={handleResend} className="grid gap-4">
      {error && <FormError>{error}</FormError>}
      <div className="grid gap-1.5">
        <label htmlFor="resend-email" className={authLabelClass}>Email</label>
        <Input
          id="resend-email"
          type="email"
          size="lg"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          autoComplete="email"
          className={authInputClass}
        />
      </div>
      <Button type="submit" size="lg" className={authButtonClass} disabled={loading}>
        {loading ? 'Sending…' : 'Resend verification email'}
      </Button>
    </form>
  )
}
