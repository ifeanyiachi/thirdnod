import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import {
  Gift,
  CreditCard,
  Package,
  Lock,
  Check,
  AlertTriangle,
  X,
} from 'lucide-react'
import {
  getGiftLink,
  validateClaimPassword,
  claimGiftLink,
} from '@/lib/gift-link.functions'
import { getSession } from '@/lib/auth.functions'
import { orTooManyTries } from '@/lib/link-tries'
import { readPhone } from '@/lib/phone'
import { UNKNOWN_ADDRESS_COUNTRY } from '@/lib/unknown-address'
import { Button, buttonVariants } from '@/components/ui/app-button'
import { fieldClass, Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PhoneWithCountryCode } from '@/components/ui/phone-input'
import { Spinner } from '@/components/ui/spinner'
import { cn, formatPrice } from '@/lib/utils'

export const Route = createFileRoute('/gift/$token')({
  loader: async ({ params }) => {
    const [{ data: link, tooManyTries }, session] = await Promise.all([
      orTooManyTries(getGiftLink({ data: { token: params.token } })).catch(() => ({ data: null, tooManyTries: false })),
      getSession(),
    ])
    return { link, session, tooManyTries }
  },
  component: GiftClaimPage,
})

type GiftContents = NonNullable<Awaited<ReturnType<typeof getGiftLink>>['contents']>

function GiftClaimPage() {
  const { link, session, tooManyTries } = Route.useLoaderData()
  const { token } = Route.useParams()

  const [password, setPassword] = useState('')
  const [unlocked, setUnlocked] = useState<GiftContents | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [verifying, setVerifying] = useState(false)

  const [shippingAddress, setShippingAddress] = useState({
    address: '',
    state: '',
    phone: '',
  })
  const [states, setStates] = useState<string[]>([])
  useEffect(() => {
    void import('country-state-city').then(({ State }) => setStates(State.getStatesOfCountry(UNKNOWN_ADDRESS_COUNTRY).map((s) => s.name)))
  }, [])

  const [claiming, setClaiming] = useState(false)
  const [claimed, setClaimed] = useState(false)
  const [claimError, setClaimError] = useState<string | null>(null)

  if (tooManyTries) {
    return (
      <CenteredCard>
        <AlertTriangle className="mx-auto size-10 text-warning-strong" />
        <h1 className="mt-4 text-title-lg text-foreground">
          Too Many Tries
        </h1>
        <p className="mt-2 text-body text-muted-foreground">
          Please wait an hour, then open your gift link again.
        </p>
      </CenteredCard>
    )
  }

  if (!link) {
    return (
      <CenteredCard>
        <X className="mx-auto size-10 text-muted-foreground/40" />
        <h1 className="mt-4 text-title-lg text-foreground">
          Gift Not Found
        </h1>
        <p className="mt-2 text-body text-muted-foreground">
          This gift link is invalid or has been removed.
        </p>
        <Link to="/" className="mt-6 inline-block text-body text-brand-strong hover:underline">
          Go home
        </Link>
      </CenteredCard>
    )
  }

  if (link.status === 'claimed') {
    return (
      <CenteredCard>
        <Check className="mx-auto size-10 text-success-strong" />
        <h1 className="mt-4 text-title-lg text-foreground">
          Already Claimed
        </h1>
        <p className="mt-2 text-body text-muted-foreground">
          This gift has already been claimed.
        </p>
        <Link to="/" className="mt-6 inline-block text-body text-brand-strong hover:underline">
          Go home
        </Link>
      </CenteredCard>
    )
  }

  if (link.status === 'expired' || link.expiresAt < new Date()) {
    return (
      <CenteredCard>
        <AlertTriangle className="mx-auto size-10 text-warning-strong" />
        <h1 className="mt-4 text-title-lg text-foreground">
          Gift Expired
        </h1>
        <p className="mt-2 text-body text-muted-foreground">
          This gift link has expired and can no longer be claimed.
        </p>
        <Link to="/" className="mt-6 inline-block text-body text-brand-strong hover:underline">
          Go home
        </Link>
      </CenteredCard>
    )
  }

  if (link.status === 'cancelled') {
    return (
      <CenteredCard>
        <X className="mx-auto size-10 text-muted-foreground/40" />
        <h1 className="mt-4 text-title-lg text-foreground">
          Gift Cancelled
        </h1>
        <p className="mt-2 text-body text-muted-foreground">
          This gift has been cancelled by the sender.
        </p>
        <Link to="/" className="mt-6 inline-block text-body text-brand-strong hover:underline">
          Go home
        </Link>
      </CenteredCard>
    )
  }

  const contents = link.contents ?? unlocked
  const needsAddress = contents?.needsAddress ?? false

  if (claimed) {
    return (
      <CenteredCard>
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-success-soft">
          <Check className="size-6 text-success-strong" />
        </div>
        <h1 className="mt-4 text-title-lg text-foreground">
          Gift Claimed!
        </h1>
        <p className="mt-2 text-body text-muted-foreground">
          {needsAddress ? 'We have your address and will deliver it to you.' : 'The gift has been added to your account.'}
        </p>
        <Link
          to="/"
          className="mt-6 inline-block text-body text-brand-strong hover:underline"
        >
          Go to dashboard
        </Link>
      </CenteredCard>
    )
  }

  const needsPassword = !contents
  const needsAuth = !session
  const items = contents?.items ?? []
  const storeCreditItems = items.filter(
    (i) => i.itemType === 'store_credit',
  )
  const physicalItems = items.filter(
    (i) => i.itemType !== 'store_credit',
  )

  const handleVerifyPassword = async () => {
    setVerifying(true)
    setPasswordError(null)
    try {
      const result = await validateClaimPassword({
        data: { token, password: password.trim() },
      })
      if (result.valid) {
        setUnlocked(result.contents)
      } else {
        setPasswordError('Incorrect password')
      }
    } catch (e) {
      setPasswordError(e instanceof Error ? e.message : 'Failed to verify password')
    } finally {
      setVerifying(false)
    }
  }

  const handleClaim = async () => {
    if (needsAddress && !readPhone(shippingAddress.phone)) {
      setClaimError('Enter a valid phone number, for example 0803 123 4567.')
      return
    }
    setClaiming(true)
    setClaimError(null)
    try {
      await claimGiftLink({
        data: {
          token,
          password: link.hasPassword ? password.trim() : undefined,
          shippingAddress: needsAddress ? { address: shippingAddress.address.trim(), state: shippingAddress.state, phone: shippingAddress.phone } : undefined,
        },
      })
      setClaimed(true)
    } catch (e) {
      setClaimError(e instanceof Error ? e.message : 'Failed to claim gift')
    } finally {
      setClaiming(false)
    }
  }

  const totalCredit = storeCreditItems.reduce(
    (sum, i) => sum + Number(i.storeCreditAmount ?? i.totalPrice),
    0,
  )

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-accent to-background px-4 py-12">
      <div className="w-full max-w-md">
        <div className="overflow-hidden rounded-2xl border border-border bg-background shadow-lg">
          {/* Header */}
          <div
            className="flex flex-col items-center gap-2 px-6 py-8"
            style={{ backgroundColor: '#fef0ec' }}
          >
            <div className="flex size-14 items-center justify-center rounded-full bg-background shadow-sm">
              <Gift className="size-7 text-brand" />
            </div>
            <h1 className="text-title-lg text-foreground">
              You&apos;ve received a gift!
            </h1>
            {!needsPassword && (
              <p className="text-body text-muted-foreground">
                From {link.senderName}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-6 px-6 py-6">
            {/* Gift contents */}
            {contents && <div className="flex flex-col gap-3">
              <Label variant="overline">
                Gift contents
              </Label>
              {storeCreditItems.length > 0 && (
                <div className="flex items-center gap-3 rounded-lg border border-border p-3">
                  <CreditCard className="size-5 shrink-0 text-brand" />
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-medium">Store Credit</p>
                    <p className="text-caption text-muted-foreground">
                      Digital delivery
                    </p>
                  </div>
                  <span className="text-body font-bold text-brand-strong">
                    {formatPrice(totalCredit.toString(), contents.currencyCode)}
                  </span>
                </div>
              )}
              {physicalItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg border border-border p-3"
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.productName ?? ''}
                      className="size-10 shrink-0 rounded-md object-cover"
                    />
                  ) : (
                    <Package className="size-5 shrink-0 text-muted-foreground" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-body font-medium">
                      {item.productName}
                    </p>
                    {item.quantity > 1 && (
                      <p className="text-caption text-muted-foreground">
                        Qty: {item.quantity}
                      </p>
                    )}
                  </div>
                  <span className="text-body font-medium">
                    {formatPrice(item.totalPrice, contents.currencyCode)}
                  </span>
                </div>
              ))}
            </div>}

            {/* Password gate. Signing in first: it reloads the page, and the password would be asked for twice. */}
            {needsPassword && !needsAuth && (
              <div className="flex flex-col gap-3">
                <p className="flex items-start gap-2 text-body text-foreground">
                  <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span>This gift is from {link.senderName}. Enter the password to claim it.</span>
                </p>
                <div className="flex gap-2">
                  <Input size="lg"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    aria-label="Gift password"
                    placeholder="e.g. K7M-4XQ"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && password) handleVerifyPassword()
                    }}
                    className="flex-1"
                  />
                  <Button
                    onClick={handleVerifyPassword}
                    disabled={!password || verifying}
                  >
                    {verifying ? (
                      <Spinner size="sm" />
                    ) : (
                      'Verify'
                    )}
                  </Button>
                </div>
                {passwordError && (
                  <p role="alert" className="text-caption text-destructive-strong">{passwordError}</p>
                )}
                <p className="text-caption text-muted-foreground">Don’t have it? Ask {link.senderName}.</p>
              </div>
            )}

            {/* Auth gate */}
            {needsAuth && (
              <div className="flex flex-col items-center gap-3 rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-body text-muted-foreground">
                  {needsPassword
                    ? `This gift is from ${link.senderName}. Sign in or create an account, then enter the password to claim it.`
                    : 'Sign in or create an account to claim this gift'}
                </p>
                <div className="flex gap-3">
                  <Link
                    to="/login"
                    search={{ redirect: `/gift/${token}` }}
                    className={cn(buttonVariants({ variant: 'brand' }))}
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/signup"
                    search={{ redirect: `/gift/${token}` }}
                    className={cn(buttonVariants({ variant: 'outline' }))}
                  >
                    Sign up
                  </Link>
                </div>
              </div>
            )}

            {/* Only when the sender didn't know it */}
            {!needsPassword && !needsAuth && needsAddress && (
              <div className="flex flex-col gap-3">
                <div>
                  <p className="text-body font-semibold text-foreground">Where should we deliver it?</p>
                  <p className="text-caption text-muted-foreground">Delivery is already paid for. {link.senderName} won’t see your address or phone number.</p>
                </div>
                <div>
                  <Label htmlFor="gift-address">Address</Label>
                  <Input
                    id="gift-address"
                    size="lg"
                    className="mt-1.5"
                    placeholder="House number, street, area"
                    autoComplete="street-address"
                    maxLength={500}
                    value={shippingAddress.address}
                    onChange={(e) => setShippingAddress((s) => ({ ...s, address: e.target.value }))}
                  />
                </div>
                <div>
                  <Label htmlFor="gift-state">State</Label>
                  <select
                    id="gift-state"
                    className={cn(fieldClass, 'mt-1.5')}
                    value={shippingAddress.state}
                    onChange={(e) => setShippingAddress((s) => ({ ...s, state: e.target.value }))}
                  >
                    <option value="">Select state</option>
                    {states.map((name) => <option key={name} value={name}>{name}</option>)}
                  </select>
                </div>
                <div>
                  <Label htmlFor="gift-phone">Phone number</Label>
                  <PhoneWithCountryCode
                    id="gift-phone"
                    className="mt-1.5"
                    value={shippingAddress.phone}
                    onChange={(phone) => setShippingAddress((s) => ({ ...s, phone }))}
                  />
                  <p className="mt-1.5 text-caption text-muted-foreground">So the courier can reach you.</p>
                </div>
              </div>
            )}

            {/* Claim button */}
            {!needsPassword && !needsAuth && (
              <>
                {claimError && (
                  <p role="alert" className="text-body text-destructive-strong">{claimError}</p>
                )}
                <Button
                  variant="brand"
                  className="w-full"
                  disabled={
                    claiming ||
                    (needsAddress && (shippingAddress.address.trim().length < 5 || !shippingAddress.state || !shippingAddress.phone))
                  }
                  onClick={handleClaim}
                >
                  {claiming ? (
                    <>
                      <Spinner size="sm" />
                      Claiming...
                    </>
                  ) : (
                    <>
                      <Gift className="size-4" />
                      Claim gift
                    </>
                  )}
                </Button>
              </>
            )}

            {/* Expiry notice */}
            <p className="text-center text-caption text-muted-foreground">
              Expires{' '}
              {new Date(link.expiresAt).toLocaleDateString('en-US', {
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}

function CenteredCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-accent to-background px-4 py-12">
      <div className="w-full max-w-sm text-center">
        <div className="rounded-2xl border border-border bg-background p-8 shadow-lg">
          {children}
        </div>
      </div>
    </div>
  )
}
