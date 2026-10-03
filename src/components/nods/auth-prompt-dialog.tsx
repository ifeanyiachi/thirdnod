import { useEffect, useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Spinner } from '@/components/ui/spinner'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

const CODE_LENGTH = 6
const RESEND_AFTER_SECONDS = 30

type Step = 'email' | 'code' | 'name' | 'password'

type AuthError = { code?: string; status?: number; message?: string } | null | undefined

function codeErrorMessage(error: NonNullable<AuthError>): string {
  if (error.status === 429) return 'Too many tries. Please wait a few minutes and try again.'
  switch (error.code) {
    case 'INVALID_OTP':
      return "That code isn't right. Check the email and try again."
    case 'OTP_EXPIRED':
      return 'That code has expired. Send a new one.'
    case 'TOO_MANY_ATTEMPTS':
      return 'Too many wrong tries. Send a new code.'
    default:
      return error.message || 'Something went wrong. Please try again.'
  }
}

function sendErrorMessage(error: NonNullable<AuthError>): string {
  if (error.status === 429) return error.message || 'Too many codes requested. Please wait a few minutes and try again.'
  return error.message || "We couldn't send a code. Please check the email and try again."
}

/**
 * Shown when a guest tries to send, pay for, or save a nod. They sign in with
 * a code emailed to them (a new account is created on first use), without
 * leaving the page, so `onSignedIn` carries on with the action and the draft
 * stays in memory. Existing users can use their password instead.
 *
 * `resumeUrl` and `onBeforeSignUp` are for flows that leave the page (Google
 * sign-in, deferred): park the draft, then come back to `resumeUrl`.
 */
export function AuthPromptDialog({
  open,
  onOpenChange,
  verb,
  onSignedIn,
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
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resendIn, setResendIn] = useState(0)

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  function goTo(next: Step) {
    setStep(next)
    setError('')
  }

  async function sendCode() {
    setError('')
    setLoading(true)
    const { error: sendError } = await authClient.emailOtp.sendVerificationOtp({
      email: email.trim(),
      type: 'sign-in',
    })
    setLoading(false)
    if (sendError) {
      setError(sendErrorMessage(sendError))
      return false
    }
    setCode('')
    setResendIn(RESEND_AFTER_SECONDS)
    return true
  }

  async function handleEmailSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (await sendCode()) goTo('code')
  }

  async function verifyCode(value: string) {
    setError('')
    setLoading(true)
    const { data, error: verifyError } = await authClient.signIn.emailOtp({
      email: email.trim(),
      otp: value,
    })
    setLoading(false)
    if (verifyError) {
      setError(codeErrorMessage(verifyError))
      return
    }
    // New accounts are created without a name; ask for the one shown on nods.
    if (!data?.user?.name?.trim()) {
      goTo('name')
      return
    }
    onSignedIn()
  }

  function handleCodeChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, CODE_LENGTH)
    setCode(digits)
    if (digits.length === CODE_LENGTH && !loading) void verifyCode(digits)
  }

  async function handleNameSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error: updateError } = await authClient.updateUser({ name: name.trim() })
    setLoading(false)
    if (updateError) {
      setError(updateError.message || "We couldn't save your name. Please try again.")
      return
    }
    onSignedIn()
  }

  async function handlePasswordSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error: signInError } = await authClient.signIn.email({ email: email.trim(), password })
    setLoading(false)
    if (signInError) {
      setError(
        signInError.status === 403
          ? 'Please verify your email first, or sign in with a code instead.'
          : signInError.message || 'Invalid email or password.',
      )
      return
    }
    onSignedIn()
  }

  const errorBox = error && (
    <div role="alert" className="rounded-sm bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white p-8">
        {step === 'email' && (
          <>
            <DialogHeader>
              <DialogTitle>Sign in to {verb} your nod</DialogTitle>
              <DialogDescription>
                We'll email you a code. No password needed, and your nod stays just as you wrote it.
              </DialogDescription>
            </DialogHeader>
            {/* "Continue with Google" goes here once it's configured (it parks the draft first). */}
            <form onSubmit={handleEmailSubmit} className="mt-2 grid gap-4">
              {errorBox}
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
              <Button type="submit" variant="brand" className="rounded-full" disabled={loading}>
                {loading && <Spinner size="sm" className="mr-1.5" />}
                Continue
              </Button>
            </form>
          </>
        )}

        {step === 'code' && (
          <>
            <DialogHeader>
              <DialogTitle>Check your email</DialogTitle>
              <DialogDescription>
                Enter the {CODE_LENGTH}-digit code we sent to{' '}
                <span className="font-medium text-foreground">{email.trim()}</span>. It expires in 10 minutes.
              </DialogDescription>
            </DialogHeader>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void verifyCode(code)
              }}
              className="mt-2 grid gap-4"
            >
              {errorBox}
              <div className="grid gap-1.5">
                <label htmlFor="auth-prompt-code" className="text-sm font-medium text-foreground">Code</label>
                <input
                  id="auth-prompt-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern={`\\d{${CODE_LENGTH}}`}
                  maxLength={CODE_LENGTH}
                  placeholder="123456"
                  value={code}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  required
                  autoFocus
                  className={`${inputClass} text-center font-mono text-lg tracking-[0.4em]`}
                />
              </div>
              <Button
                type="submit"
                variant="brand"
                className="rounded-full"
                disabled={loading || code.length !== CODE_LENGTH}
              >
                {loading && <Spinner size="sm" className="mr-1.5" />}
                Continue
              </Button>
            </form>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              {resendIn > 0 ? (
                <span>Resend code in {resendIn}s</span>
              ) : (
                <button
                  type="button"
                  onClick={() => void sendCode()}
                  disabled={loading}
                  className="font-medium text-foreground hover:underline"
                >
                  Resend code
                </button>
              )}
              <button
                type="button"
                onClick={() => goTo('email')}
                className="font-medium text-foreground hover:underline"
              >
                Use a different email
              </button>
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => goTo('password')}
                className="font-medium text-foreground hover:underline"
              >
                Sign in with password instead
              </button>
            </p>
          </>
        )}

        {step === 'name' && (
          <>
            <DialogHeader>
              <DialogTitle>One last thing</DialogTitle>
              <DialogDescription>Add the name people will see on your nods.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleNameSubmit} className="mt-2 grid gap-4">
              {errorBox}
              <div className="grid gap-1.5">
                <label htmlFor="auth-prompt-name" className="text-sm font-medium text-foreground">
                  Your name, shown on your nods
                </label>
                <input
                  id="auth-prompt-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  autoFocus
                  autoComplete="name"
                  className={inputClass}
                />
              </div>
              <Button type="submit" variant="brand" className="rounded-full" disabled={loading || !name.trim()}>
                {loading && <Spinner size="sm" className="mr-1.5" />}
                {verb === 'save' ? 'Save my nod' : 'Send my nod'}
              </Button>
            </form>
          </>
        )}

        {step === 'password' && (
          <>
            <DialogHeader>
              <DialogTitle>Sign in to {verb} your nod</DialogTitle>
              <DialogDescription>Welcome back. Your nod stays just as you wrote it.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handlePasswordSubmit} className="mt-2 grid gap-4">
              {errorBox}
              <div className="grid gap-1.5">
                <label htmlFor="auth-prompt-pw-email" className="text-sm font-medium text-foreground">Email</label>
                <input
                  id="auth-prompt-pw-email"
                  type="email"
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
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoFocus
                  autoComplete="current-password"
                  className={inputClass}
                />
              </div>
              <Button type="submit" variant="brand" className="rounded-full" disabled={loading}>
                {loading && <Spinner size="sm" className="mr-1.5" />}
                Sign in
              </Button>
            </form>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              <button
                type="button"
                onClick={() => goTo('email')}
                className="font-medium text-foreground hover:underline"
              >
                Email me a code instead
              </button>
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
