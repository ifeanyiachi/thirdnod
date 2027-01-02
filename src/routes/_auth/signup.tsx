import { createFileRoute, Link } from '@tanstack/react-router'
import { useState } from 'react'
import { authClient, signIn } from '@/lib/auth-client'
import {
  AuthSplit,
  FormError,
  GoogleSignIn,
  PasswordInput,
  PasswordRules,
  authLabelClass,
  authLinkClass,
} from '@/components/auth/auth-form'
import { Button } from '@/components/ui/app-button'
import { Input } from '@/components/ui/input'
import { safeRedirectPath } from '@/lib/safe-redirect'
import { cn } from '@/lib/utils'

export const Route = createFileRoute('/_auth/signup')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => {
    const path = safeRedirectPath(search.redirect)
    return path ? { redirect: path } : {}
  },
  component: SignupPage,
})

function SignupPage() {
  const { redirect: redirectTo } = Route.useSearch()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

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

    const maxAttempts = 3
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const { error: signUpError } = await authClient.signUp.email({
        email,
        password,
        name,
        callbackURL: redirectTo ?? '/nods',
      })

      if (!signUpError) {
        window.location.href = `/verify-email?callbackURL=${encodeURIComponent(redirectTo ?? '/nods')}`
        return
      }

      const isServerError = !signUpError.status || signUpError.status >= 500
      if (isServerError && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, attempt * 250))
        continue
      }

      setError(
        isServerError
          ? 'Unable to reach the server. Please try again in a moment.'
          : signUpError.message || 'Unable to create account. Please try again or use a different email.',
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
      title="Create your account"
      description="It’s free to send a nod, and nobody needs an account to open one."
      art="bud"
      name={name}
    >
      <GoogleSignIn onClick={handleGoogleSignIn} />

      <form onSubmit={handleSubmit} className="grid gap-4">
        {error && <FormError>{error}</FormError>}
        <div className="grid gap-1.5">
          <label htmlFor="name" className={authLabelClass}>Display name</label>
          <Input
            id="name"
            type="text"
            size="lg"
            placeholder="Ada Obi"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoComplete="name"
            aria-describedby="name-hint"
          />
          <p id="name-hint" className="text-body-sm text-muted-foreground">
            This is what will show up on your nods
          </p>
        </div>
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
        <div className="grid gap-1.5">
          <label htmlFor="password" className={authLabelClass}>Password</label>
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
        <Button type="submit" className="w-full" disabled={loading}>
          {loading ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="text-body text-ink-soft">
        Already have an account?{' '}
        <Link
          to="/login"
          search={redirectTo ? { redirect: redirectTo } : {}}
          className={cn('inline-block py-2.5', authLinkClass)}
        >
          Sign in
        </Link>
      </p>
    </AuthSplit>
  )
}
