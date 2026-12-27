import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import {
  AuthSplit,
  FormError,
  authLabelClass,
  authLinkClass,
} from '@/components/auth/auth-form'
import { Button, buttonVariants } from '@/components/ui/app-button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_auth/forgot-password')({
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)

    await authClient.requestPasswordReset(
      { email, redirectTo: '/reset-password' },
      {
        onError: (ctx) => {
          setError(
            ctx.response?.status === 429
              ? 'Too many reset emails requested. Please try again later.'
              : 'We couldn’t send the email. Please try again.',
          )
          setLoading(false)
        },
        onSuccess: () => {
          setSent(true)
          setLoading(false)
        },
      },
    )
  }

  if (sent) {
    return (
      <AuthSplit
        art="bud"
        title="Check your email"
        description={`If an account exists for ${email}, we sent a password reset link.`}
      >
        <Link to="/login" className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}>
          Back to sign in
        </Link>
      </AuthSplit>
    )
  }

  return (
    <AuthSplit
      art="wilted"
      title="Reset your password"
      description="Enter your email and we’ll send you a reset link."
    >
      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && <FormError>{error}</FormError>}
        <div className="grid gap-1.5">
          <label htmlFor="email" className={authLabelClass}>Email</label>
          <Input
            id="email"
            type="email"
            size="lg"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
          />
        </div>
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>

      <p className="text-body">
        <Link to="/login" className={cn('inline-block py-2.5', authLinkClass)}>
          Back to sign in
        </Link>
      </p>
    </AuthSplit>
  )
}
