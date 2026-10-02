import { useState } from 'react'
import { MailCheck } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type Mode = 'signup' | 'signin'

/**
 * Shown when a guest tries to send, pay for, or save a nod. Signing in
 * establishes the session in place, so `onSignedIn` can carry on with the
 * action. Signing up requires email verification first: `onBeforeSignUp`
 * parks the draft, and the verification link (`resumeUrl`) brings them back.
 */
export function AuthPromptDialog({
  open,
  onOpenChange,
  verb,
  resumeUrl,
  onSignedIn,
  onBeforeSignUp,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** What they were doing: "send" or "save". */
  verb: string
  resumeUrl: string
  onSignedIn: () => void
  /** Persists the draft; resolves false if part of it (the voice note) couldn't be kept. */
  onBeforeSignUp: () => Promise<boolean>
}) {
  const [mode, setMode] = useState<Mode>('signup')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [verifySent, setVerifySent] = useState<{ email: string; audioLost: boolean } | null>(null)

  function switchMode(next: Mode) {
    setMode(next)
    setError('')
  }

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    if (mode === 'signin') {
      setLoading(true)
      const { error: signInError } = await authClient.signIn.email({ email, password })
      setLoading(false)
      if (signInError) {
        setError(
          signInError.status === 403
            ? 'Please verify your email first. Check your inbox for the link.'
            : signInError.message || 'Invalid email or password.',
        )
        return
      }
      onSignedIn()
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
      setError('Password must include uppercase, lowercase, and a number')
      return
    }

    setLoading(true)
    const savedFully = await onBeforeSignUp()
    const { error: signUpError } = await authClient.signUp.email({
      email,
      password,
      name: name.trim(),
      callbackURL: resumeUrl,
    })
    setLoading(false)
    if (signUpError) {
      setError(signUpError.message || 'Unable to create account. Please try again or use a different email.')
      return
    }
    setVerifySent({ email, audioLost: !savedFully })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white p-8">
        {verifySent ? (
          <div className="text-center">
            <MailCheck className="mx-auto size-10 text-brand" />
            <DialogHeader>
              <DialogTitle className="mt-4 text-center">Check your inbox</DialogTitle>
              <DialogDescription className="mt-2 text-center">
                We sent a verification link to <span className="font-medium text-foreground">{verifySent.email}</span>.
                Open it on this device and you'll land right back here with your nod ready to send.
              </DialogDescription>
            </DialogHeader>
            {verifySent.audioLost && (
              <p className="mt-3 text-xs text-amber-700">
                Your voice note was too large to keep, so you'll need to record it again.
              </p>
            )}
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>
                {mode === 'signup' ? `Create an account to ${verb} your nod` : `Sign in to ${verb} your nod`}
              </DialogTitle>
              <DialogDescription>
                {mode === 'signup'
                  ? "Your nod stays just as you wrote it. It only takes a moment."
                  : 'Welcome back. Your nod stays just as you wrote it.'}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="mt-2 grid gap-4">
              {error && (
                <div className="rounded-sm bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</div>
              )}
              {mode === 'signup' && (
                <div className="grid gap-1.5">
                  <label htmlFor="auth-prompt-name" className="text-sm font-medium text-foreground">Your name</label>
                  <input
                    id="auth-prompt-name"
                    type="text"
                    placeholder="How they'll see you"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoComplete="name"
                    className={inputClass}
                  />
                </div>
              )}
              <div className="grid gap-1.5">
                <label htmlFor="auth-prompt-email" className="text-sm font-medium text-foreground">Email</label>
                <input
                  id="auth-prompt-email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  className={inputClass}
                />
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="auth-prompt-password" className="text-sm font-medium text-foreground">Password</label>
                <input
                  id="auth-prompt-password"
                  type="password"
                  placeholder={mode === 'signup' ? 'At least 8 characters' : undefined}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  className={inputClass}
                />
              </div>
              <Button type="submit" variant="brand" className="rounded-full" disabled={loading}>
                {loading && <Spinner size="sm" className="mr-1.5" />}
                {mode === 'signup' ? 'Create account' : 'Sign in'}
              </Button>
            </form>

            <p className="mt-2 text-center text-xs text-muted-foreground">
              {mode === 'signup' ? 'Already have an account?' : 'New to Thirdnod?'}{' '}
              <button
                type="button"
                onClick={() => switchMode(mode === 'signup' ? 'signin' : 'signup')}
                className="font-medium text-foreground hover:underline"
              >
                {mode === 'signup' ? 'Sign in' : 'Create an account'}
              </button>
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
