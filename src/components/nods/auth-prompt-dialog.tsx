import { useEffect, useState } from 'react'
import { Mail } from 'lucide-react'
import { authClient } from '@/lib/auth-client'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Separator } from '@/components/ui/separator'
import { Spinner } from '@/components/ui/spinner'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

// Same size as the composer's Send button.
const buttonClass = 'h-11 w-full rounded-full text-body font-semibold'

const CODE_LENGTH = 6
const RESEND_AFTER_SECONDS = 30

type Step = 'email' | 'code' | 'name'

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
 * Shown when a guest tries to send, pay for, or save a nod. Email + password,
 * or a code emailed to them (a new account is created on first use), signs
 * them in without leaving the page, so `onSignedIn` carries on with the action
 * and the draft stays in memory.
 *
 * Google sign-in leaves the page: `onBeforeSignUp` parks the draft, then
 * Google sends them back to `resumeUrl`.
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
  const [step, setStep] = useState<Step>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const [googleWarned, setGoogleWarned] = useState(false)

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

  async function handleEmailCode() {
    if (!email.trim()) {
      setError('Enter your email first.')
      return
    }
    if (await sendCode()) goTo('code')
  }

  async function handleGoogleSignIn() {
    setError('')
    setLoading(true)
    // Google leaves the page, so park the draft first; resumeUrl restores it.
    const keptFully = await onBeforeSignUp()
    if (!keptFully && !googleWarned) {
      setLoading(false)
      setGoogleWarned(true)
      setError("Your voice note can't come with you through Google sign-in. Continue again to go without it, or use your email instead.")
      return
    }
    const { error: socialError } = await authClient.signIn.social({ provider: 'google', callbackURL: resumeUrl })
    if (socialError) {
      setLoading(false)
      setError(socialError.message || "We couldn't reach Google. Please try again.")
    }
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
    <div role="alert" className="rounded-sm bg-destructive/10 px-3 py-2 text-caption text-destructive">{error}</div>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="bg-white p-8">
        {step === 'email' && (
          <>
            <DialogHeader>
              <DialogTitle>Sign in to {verb} your nod</DialogTitle>
              <DialogDescription>Your nod stays just as you wrote it.</DialogDescription>
            </DialogHeader>
            <div className="mt-2 grid gap-4">
              {errorBox}
              <Button
                type="button"
                variant="outline"
                className={buttonClass}
                onClick={() => void handleGoogleSignIn()}
                disabled={loading}
              >
                <GoogleIcon />
                Continue with Google
              </Button>
              <div className="relative">
                <Separator />
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-2 text-caption text-muted-foreground">
                  or
                </span>
              </div>
              <form onSubmit={handlePasswordSubmit} className="grid gap-4">
                <div className="grid gap-1.5">
                  <label htmlFor="auth-prompt-email" className="text-body font-medium text-foreground">Email</label>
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
                  <label htmlFor="auth-prompt-password" className="text-body font-medium text-foreground">Password</label>
                  <input
                    id="auth-prompt-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="current-password"
                    className={inputClass}
                  />
                </div>
                <Button type="submit" variant="brand" className={buttonClass} disabled={loading}>
                  {loading && <Spinner size="sm" className="mr-1.5" />}
                  Sign in
                </Button>
              </form>
            </div>
            <div className="mt-4 grid gap-2.5 border-t border-border pt-4">
              <p className="text-center text-body font-medium text-foreground">New here, or no password?</p>
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleEmailCode()}
                disabled={loading}
                className={`${buttonClass} border-brand bg-card text-brand-strong hover:bg-brand/5 hover:text-brand-strong`}
              >
                <Mail />
                Email me a code
              </Button>
            </div>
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
                <label htmlFor="auth-prompt-code" className="text-body font-medium text-foreground">Code</label>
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
                  className={`${inputClass} text-center font-mono text-title-sm font-normal`}
                />
              </div>
              <Button
                type="submit"
                variant="brand"
                className={buttonClass}
                disabled={loading || code.length !== CODE_LENGTH}
              >
                {loading && <Spinner size="sm" className="mr-1.5" />}
                Continue
              </Button>
            </form>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-caption text-muted-foreground">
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
            <p className="mt-3 text-center text-caption text-muted-foreground">
              <button
                type="button"
                onClick={() => goTo('email')}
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
                <label htmlFor="auth-prompt-name" className="text-body font-medium text-foreground">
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
              <Button type="submit" variant="brand" className={buttonClass} disabled={loading || !name.trim()}>
                {loading && <Spinner size="sm" className="mr-1.5" />}
                {verb === 'save' ? 'Save my nod' : 'Send my nod'}
              </Button>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function GoogleIcon() {
  return (
    <svg className="mr-2 size-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  )
}
