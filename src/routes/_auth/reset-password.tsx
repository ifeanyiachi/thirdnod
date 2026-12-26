import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { authClient } from '@/lib/auth-client'
import {
  AuthSplit,
  FormError,
  PasswordInput,
  PasswordRules,
  authButtonClass,
  authLabelClass,
} from '@/components/auth/auth-form'
import { Button, buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_auth/reset-password')({
  validateSearch: (search: Record<string, unknown>) => ({
    token: (search.token as string) ?? '',
  }),
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  const navigate = useNavigate()
  const { token } = Route.useSearch()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  if (!token) {
    return (
      <AuthSplit
        art="wilted"
        title="Invalid link"
        description="This password reset link is invalid or has expired."
      >
        <Link to="/forgot-password" className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), authButtonClass, 'bg-card')}>
          Request a new link
        </Link>
      </AuthSplit>
    )
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must include uppercase, lowercase, and a number')
      return
    }

    setLoading(true)

    await authClient.resetPassword(
      { newPassword: password, token },
      {
        onError: () => {
          setError('Unable to reset password. The link may be invalid or expired.')
          setLoading(false)
        },
        onSuccess: () => {
          navigate({ to: '/login' })
        },
      },
    )
  }

  return (
    <AuthSplit art="bud" title="Set new password" description="Choose a new password for your account.">
      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && <FormError>{error}</FormError>}
        <div className="grid gap-1.5">
          <label htmlFor="password" className={authLabelClass}>New password</label>
          <PasswordInput
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
            aria-describedby="password-rules"
          />
          <PasswordRules id="password-rules" password={password} />
        </div>
        <Button type="submit" size="lg" className={authButtonClass} disabled={loading}>
          {loading ? 'Resetting…' : 'Reset password'}
        </Button>
      </form>
    </AuthSplit>
  )
}
