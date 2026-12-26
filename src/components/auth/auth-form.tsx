import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Check, Circle } from 'lucide-react'
import { Logo } from '@/components/brand/logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { BouquetArt, BudArt, WiltedArt } from './flower-art'

/** Auth page: form on the left, flowers on the right (on top on phones). */
export function AuthSplit({
  title,
  description,
  art,
  name,
  children,
}: {
  title: string
  description: string
  art: 'bouquet' | 'bud' | 'wilted'
  /** Labels the bud's vase "From …". */
  name?: string
  children?: React.ReactNode
}) {
  const tall = art === 'bouquet'
  const artClass = cn('lg:h-auto lg:max-h-[80vh] lg:w-135 lg:max-w-full', tall ? 'h-66' : 'h-41')

  return (
    <main className="relative flex min-h-svh flex-col bg-card lg:flex-row">
      <Link to="/" className="absolute left-5 top-2 z-10 flex h-11 items-center rounded-md lg:left-14 lg:top-8">
        <Logo />
      </Link>
      <div
        className={cn(
          'flex shrink-0 items-end overflow-hidden bg-highlight pb-1.5 lg:order-last lg:h-auto lg:flex-[1.15] lg:items-center lg:justify-center lg:p-10',
          tall ? 'h-76 justify-center pl-12 sm:pl-0' : 'h-50 justify-end pr-6 sm:justify-center sm:pr-0',
        )}
      >
        {art === 'bouquet' && <BouquetArt className={artClass} />}
        {art === 'bud' && <BudArt name={name} className={artClass} />}
        {art === 'wilted' && <WiltedArt className={artClass} />}
      </div>
      <div className="flex flex-1 justify-center px-5 pb-6 pt-6 lg:items-center lg:px-14 lg:pb-10 lg:pt-24">
        <div className="grid w-full max-w-100 content-start gap-4 lg:gap-5">
          <div className="grid gap-2">
            <h1 className="text-headline text-foreground">{title}</h1>
            <p className="text-pretty text-body-lg text-ink-soft">{description}</p>
          </div>
          {children}
        </div>
      </div>
    </main>
  )
}

export function FormError({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-destructive-soft px-3.5 py-2.5 text-body text-destructive-strong">
      {children}
    </p>
  )
}

export const authLinkClass =
  'font-semibold text-brand-strong underline underline-offset-4 hover:text-brand-deep'
export const authLabelClass = 'text-body font-semibold text-ink-soft'
export const authInputClass = 'h-12 border-placeholder px-3.5'
export const authButtonClass = 'h-12 w-full rounded-lg text-body-lg font-semibold'

/** Password input with a Show/Hide button. */
export function PasswordInput({ className, ...props }: Omit<React.ComponentProps<typeof Input>, 'type' | 'size'>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="relative">
      <Input {...props} size="lg" type={visible ? 'text' : 'password'} className={cn(authInputClass, 'pr-18', className)} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? 'Hide password' : 'Show password'}
        className="absolute right-0.5 top-0.5 h-11 rounded-md px-3.5 text-body font-semibold text-ink-soft hover:text-foreground focus-visible:outline-2 focus-visible:outline-brand"
      >
        {visible ? 'Hide' : 'Show'}
      </button>
    </div>
  )
}

const PASSWORD_RULES = [
  { label: '8+ characters', test: (p: string) => p.length >= 8 },
  { label: 'Upper & lower case', test: (p: string) => /[A-Z]/.test(p) && /[a-z]/.test(p) },
  { label: 'A number', test: (p: string) => /\d/.test(p) },
]

/** Ticks off the password rules as they are met. Point the input's aria-describedby at `id`. */
export function PasswordRules({ id, password }: { id: string; password: string }) {
  return (
    <ul id={id} className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-body-sm">
      {PASSWORD_RULES.map(({ label, test }) => {
        const met = test(password)
        const Icon = met ? Check : Circle
        return (
          <li
            key={label}
            className={cn('flex items-center gap-1', met ? 'text-success-strong' : 'text-muted-foreground')}
          >
            <Icon aria-hidden="true" className="size-3.5" />
            {label}
            {met && <span className="sr-only">(done)</span>}
          </li>
        )
      })}
    </ul>
  )
}

/** "or" divider and the Google button. */
export function GoogleSignIn({ onClick }: { onClick: () => void }) {
  return (
    <>
      <div className="flex items-center gap-3.5 text-body text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        or
      </div>
      <Button variant="outline" size="lg" className={cn(authButtonClass, 'gap-2.5 bg-card')} onClick={onClick}>
        <svg aria-hidden="true" className="size-4.5" viewBox="0 0 24 24">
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
    </>
  )
}
