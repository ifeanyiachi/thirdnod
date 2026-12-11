import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { signIn, signUp, sendVerificationEmail } from '@/lib/auth-client'
import { getSession } from '@/lib/auth.functions'
import { createWorkspace } from '@/lib/workspace.functions'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'

const inputClass =
  'w-full rounded-lg border border-border bg-transparent px-3 py-2 text-body text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-border'

type Step = 'workspace' | 'account' | 'verify' | 'create'

export const Route = createFileRoute('/open-workspace')({
  validateSearch: (
    search: Record<string, unknown>,
  ): {
    workspaceName?: string
    workspaceDescription?: string
    step?: Step
  } => {
    const workspaceName = search.workspaceName as string | undefined
    const workspaceDescription = search.workspaceDescription as
      | string
      | undefined
    const step = search.step as string | undefined
    const validSteps: Step[] = ['workspace', 'account', 'verify', 'create']
    return {
      workspaceName: workspaceName || undefined,
      workspaceDescription: workspaceDescription || undefined,
      step: validSteps.includes(step as Step)
        ? (step as Step)
        : undefined,
    }
  },
  beforeLoad: async () => {
    const session = await getSession()
    return { session }
  },
  component: OpenWorkspacePage,
})

function OpenWorkspacePage() {
  const { session } = Route.useRouteContext()
  const { workspaceName, workspaceDescription, step } = Route.useSearch()

  if (session && step === 'create' && workspaceName) {
    return (
      <PageShell>
        <CreatingStep
          workspaceName={workspaceName}
          workspaceDescription={workspaceDescription}
        />
      </PageShell>
    )
  }

  if (session) {
    return (
      <PageShell>
        <LoggedInWorkspaceForm />
      </PageShell>
    )
  }

  return (
    <PageShell>
      <UnauthenticatedFlow
        initialWorkspaceName={workspaceName}
        initialWorkspaceDescription={workspaceDescription}
        initialStep={step}
      />
    </PageShell>
  )
}

function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <h1 className="text-title-sm">Thirdnod</h1>
          <p className="mt-1 text-caption text-muted-foreground">
            Open a workspace for your team
          </p>
        </div>
        {children}
      </div>
    </div>
  )
}

// ── Logged-in user: workspace form only ─────────────────────────────────────

function LoggedInWorkspaceForm() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const { workspace } = await createWorkspace({
        data: { name, description: description || undefined },
      })
      navigate({
        to: '/workspace/$slug/dashboard',
        params: { slug: workspace.slug },
      })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create workspace')
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create your workspace</CardTitle>
        <CardDescription>
          Set up a workspace for your team
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4">
          {error && (
            <div className="rounded-sm bg-destructive/10 px-3 py-2 text-caption text-destructive">
              {error}
            </div>
          )}
          <div className="grid gap-1.5">
            <label htmlFor="ws-name" className="text-body font-medium text-foreground">
              Company or team name
            </label>
            <input
              id="ws-name"
              type="text"
              placeholder="Acme Corp"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="ws-desc" className="text-body font-medium text-foreground">
              Description{' '}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="ws-desc"
              placeholder="What does your team do?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? 'Creating workspace…' : 'Create workspace'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}

// ── Unauthenticated: multi-step flow ────────────────────────────────────────

function UnauthenticatedFlow({
  initialWorkspaceName,
  initialWorkspaceDescription,
  initialStep,
}: {
  initialWorkspaceName?: string
  initialWorkspaceDescription?: string
  initialStep?: Step
}) {
  const [currentStep, setCurrentStep] = useState<'workspace' | 'account' | 'verify'>(
    initialStep === 'verify' ? 'verify' : initialStep === 'account' && initialWorkspaceName ? 'account' : 'workspace',
  )
  const [wsName, setWsName] = useState(initialWorkspaceName ?? '')
  const [wsDescription, setWsDescription] = useState(initialWorkspaceDescription ?? '')

  if (currentStep === 'workspace') {
    return (
      <WorkspaceStep
        name={wsName}
        description={wsDescription}
        onNameChange={setWsName}
        onDescriptionChange={setWsDescription}
        onNext={() => setCurrentStep('account')}
      />
    )
  }

  if (currentStep === 'account') {
    return (
      <AccountStep
        workspaceName={wsName}
        workspaceDescription={wsDescription}
        onBack={() => setCurrentStep('workspace')}
        onVerify={() => setCurrentStep('verify')}
      />
    )
  }

  return (
    <VerifyStep
      workspaceName={wsName}
      workspaceDescription={wsDescription}
    />
  )
}

// ── Step 1: Workspace details ───────────────────────────────────────────────

function WorkspaceStep({
  name,
  description,
  onNameChange,
  onDescriptionChange,
  onNext,
}: {
  name: string
  description: string
  onNameChange: (v: string) => void
  onDescriptionChange: (v: string) => void
  onNext: () => void
}) {
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    onNext()
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Name your workspace</CardTitle>
        <CardDescription>
          This is where your team will share appreciation
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <div className="grid gap-1.5">
            <label htmlFor="ws-name" className="text-body font-medium text-foreground">
              Company or team name
            </label>
            <input
              id="ws-name"
              type="text"
              placeholder="Acme Corp"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              required
              autoFocus
              className={inputClass}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="ws-desc" className="text-body font-medium text-foreground">
              Description{' '}
              <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="ws-desc"
              placeholder="What does your team do?"
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              rows={2}
            />
          </div>
          <Button type="submit">Continue</Button>
        </form>
      </CardContent>
    </Card>
  )
}

// ── Step 2: Account creation ────────────────────────────────────────────────

function AccountStep({
  workspaceName,
  workspaceDescription,
  onBack,
  onVerify,
}: {
  workspaceName: string
  workspaceDescription: string
  onBack: () => void
  onVerify: () => void
}) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  function buildCallbackURL() {
    const params = new URLSearchParams({ step: 'create' })
    params.set('workspaceName', workspaceName)
    if (workspaceDescription) {
      params.set('workspaceDescription', workspaceDescription)
    }
    return `/open-workspace?${params.toString()}`
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')

    if (password !== confirmPassword) {
      setError('Passwords do not match')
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

    await signUp.email(
      { email, password, name, callbackURL: buildCallbackURL() },
      {
        onError: () => {
          setError('Unable to create account. Please try again or use a different email.')
          setLoading(false)
        },
        onSuccess: () => {
          onVerify()
        },
      },
    )
  }

  async function handleGoogleSignIn() {
    await signIn.social({
      provider: 'google',
      callbackURL: buildCallbackURL(),
    })
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create your account</CardTitle>
        <CardDescription>
          Setting up <span className="font-medium text-foreground">{workspaceName}</span>
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid gap-4">
          {error && (
            <div className="rounded-sm bg-destructive/10 px-3 py-2 text-caption text-destructive">
              {error}
            </div>
          )}
          <div className="grid gap-1.5">
            <label htmlFor="name" className="text-body font-medium text-foreground">
              Full name
            </label>
            <input
              id="name"
              type="text"
              placeholder="Jane Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoComplete="name"
              className={inputClass}
            />
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="email" className="text-body font-medium text-foreground">
              Email
            </label>
            <input
              id="email"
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
            <label htmlFor="password" className="text-body font-medium text-foreground">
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
            <label htmlFor="confirmPassword" className="text-body font-medium text-foreground">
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
          <Button type="submit" disabled={loading}>
            {loading ? 'Creating account…' : 'Create account'}
          </Button>
        </form>

        <div className="relative my-4">
          <Separator />
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-caption text-muted-foreground">
            or
          </span>
        </div>

        <Button variant="outline" className="w-full" onClick={handleGoogleSignIn}>
          <svg className="mr-2 size-4" viewBox="0 0 24 24">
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
          Continue with Google
        </Button>

        <button
          type="button"
          onClick={onBack}
          className="mt-4 w-full text-center text-caption text-muted-foreground hover:underline"
        >
          &larr; Back to workspace details
        </button>
      </CardContent>
    </Card>
  )
}

// ── Step 3: Verify email ────────────────────────────────────────────────────

function VerifyStep({
  workspaceName,
  workspaceDescription,
}: {
  workspaceName: string
  workspaceDescription: string
}) {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  function buildCallbackURL() {
    const params = new URLSearchParams({ step: 'create' })
    params.set('workspaceName', workspaceName)
    if (workspaceDescription) {
      params.set('workspaceDescription', workspaceDescription)
    }
    return `/open-workspace?${params.toString()}`
  }

  async function handleResend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    setLoading(true)

    await sendVerificationEmail(
      { email, callbackURL: buildCallbackURL() },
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

  return (
    <Card>
      <CardHeader>
        <CardTitle>Check your email</CardTitle>
        <CardDescription>
          We sent you a verification link. Please check your inbox and click the
          link to verify your email address.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {sent ? (
          <div className="rounded-sm bg-brand/10 px-3 py-2 text-center text-caption text-brand-strong">
            Verification email sent! Check your inbox.
          </div>
        ) : (
          <form onSubmit={handleResend} className="grid gap-4">
            {error && (
              <div className="rounded-sm bg-destructive/10 px-3 py-2 text-caption text-destructive">
                {error}
              </div>
            )}
            <div className="grid gap-1.5">
              <label htmlFor="resend-email" className="text-body font-medium text-foreground">
                Email
              </label>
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
              {loading ? 'Sending…' : 'Resend verification email'}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  )
}

// ── Auto-create workspace after verification ────────────────────────────────

function CreatingStep({
  workspaceName,
  workspaceDescription,
}: {
  workspaceName: string
  workspaceDescription?: string
}) {
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const creating = useRef(false)

  useEffect(() => {
    if (creating.current) return
    creating.current = true

    createWorkspace({
      data: { name: workspaceName, description: workspaceDescription },
    })
      .then(({ workspace }) => {
        navigate({
          to: '/workspace/$slug/dashboard',
          params: { slug: workspace.slug },
        })
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Failed to create workspace')
      })
  }, [workspaceName, workspaceDescription, navigate])

  if (error) {
    return <CreatingErrorFallback error={error} workspaceName={workspaceName} />
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Setting up your workspace…</CardTitle>
        <CardDescription>
          Creating <span className="font-medium text-foreground">{workspaceName}</span>.
          This will only take a moment.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex justify-center py-4">
          <Spinner size="lg" />
        </div>
      </CardContent>
    </Card>
  )
}

function CreatingErrorFallback({
  error,
  workspaceName,
}: {
  error: string
  workspaceName: string
}) {
  const navigate = useNavigate()
  const [name, setName] = useState(workspaceName)
  const [loading, setLoading] = useState(false)
  const [submitError, setSubmitError] = useState(error)

  async function handleRetry(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setSubmitError('')
    setLoading(true)

    try {
      const { workspace } = await createWorkspace({
        data: { name },
      })
      navigate({
        to: '/workspace/$slug/dashboard',
        params: { slug: workspace.slug },
      })
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create workspace')
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Something went wrong</CardTitle>
        <CardDescription>
          We couldn&apos;t create your workspace. You can try again below.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleRetry} className="grid gap-4">
          {submitError && (
            <div className="rounded-sm bg-destructive/10 px-3 py-2 text-caption text-destructive">
              {submitError}
            </div>
          )}
          <div className="grid gap-1.5">
            <label htmlFor="retry-name" className="text-body font-medium text-foreground">
              Workspace name
            </label>
            <input
              id="retry-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className={inputClass}
            />
          </div>
          <Button type="submit" disabled={loading}>
            {loading ? 'Creating…' : 'Try again'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
