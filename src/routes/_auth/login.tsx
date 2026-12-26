import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { authClient, signIn } from '@/lib/auth-client'
import {
  AuthSplit,
  FormError,
  GoogleSignIn,
  PasswordInput,
  authButtonClass,
  authInputClass,
  authLabelClass,
  authLinkClass,
} from '@/components/auth/auth-form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_auth/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const raw = search.redirect as string | undefined
    if (raw && raw.startsWith('/') && !raw.startsWith('//')) {
      return { redirect: raw }
    }
    return {}
  },
  component: LoginPage,
})

function LoginPage() {
  const { redirect: redirectTo } = Route.useSearch()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)

    const maxAttempts = 3
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const { error: signInError } = await authClient.signIn.email({
        email,
        password,
      })

      if (!signInError) {
        window.location.replace(redirectTo ?? '/nods')
        return
      }

      const isServerError = !signInError.status || signInError.status >= 500
      if (isServerError && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 250))
        continue
      }

      setError(
        isServerError
          ? 'Unable to reach the server. Please try again in a moment.'
          : signInError.message || 'Invalid email or password',
      )
      setLoading(false)
      return
    }
  }

  async function handleGoogleSignIn() {
    await signIn.social({ provider: 'google', callbackURL: redirectTo ?? '/nods' })
  }

  return (
    <AuthSplit
      title="Welcome back"
      description="Sign in to send a nod or read the ones you’ve kept."
      art="bouquet"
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
            className={authInputClass}
          />
        </div>
        <div className="grid gap-1.5">
          <div className="flex items-baseline justify-between">
            <label htmlFor="password" className={authLabelClass}>Password</label>
            <Link
              to="/forgot-password"
              className={cn('py-1 text-body', authLinkClass)}
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </div>
        <Button type="submit" size="lg" className={authButtonClass} disabled={loading}>
          {loading ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <GoogleSignIn onClick={handleGoogleSignIn} />

      <p className="text-body text-ink-soft">
        New to thirdnod?{' '}
        <Link
          to="/signup"
          search={redirectTo ? { redirect: redirectTo } : {}}
          className={cn('inline-block py-2.5', authLinkClass)}
        >
          Create an account
        </Link>
      </p>
    </AuthSplit>
  )
}
