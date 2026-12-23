import { useState } from 'react'
import { Send } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  CONTACT_EMAILS,
  CONTACT_TOPICS,
  CONTACT_TOPIC_NAMES,
  contactMessageSchema,
  type ContactTopic,
} from '@/lib/contact-message'
import { sendContactMessage } from '@/lib/contact-message.functions'
import { cn } from '@/lib/utils'

type Status = 'idle' | 'sending' | 'sent' | 'rate-limited' | 'send-failed'
type Errors = Partial<Record<'name' | 'email' | 'message', string>>

const FIELD = 'rounded-xl border bg-white px-3.5 text-body-lg'

export function ContactForm({ className }: { className?: string }) {
  const [topic, setTopic] = useState<ContactTopic>(CONTACT_TOPIC_NAMES[0])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<Errors>({})

  const [status, setStatus] = useState<Status>('idle')

  async function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    if (status === 'sending') return
    const parsed = contactMessageSchema.safeParse({ name, email, topic, message })
    if (!parsed.success) {
      const next: Errors = {}
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Errors
        next[key] ??= issue.message
      }
      setErrors(next)
      const first = (['name', 'email', 'message'] as const).find((k) => next[k])
      if (first) document.getElementById(`contact-${first}`)?.focus()
      return
    }
    setErrors({})
    setStatus('sending')
    try {
      const result = await sendContactMessage({ data: parsed.data })
      setStatus(result.ok ? 'sent' : result.reason)
      if (result.ok) setMessage('')
    } catch {
      setStatus('send-failed')
    }
  }

  return (
    <div className={cn('rounded-3xl p-5 text-foreground sm:p-8', className)}>
      {status === 'sent' ? (
        <div role="status" className="flex flex-col items-start gap-2">
          <h2 className="text-title-lg">Got it, thank you.</h2>
          <p className="text-body-lg text-muted-foreground">
            We’ll reply by email.
          </p>
          <button
            type="button"
            onClick={() => setStatus('idle')}
            className="min-h-11 rounded-lg text-body-lg font-semibold text-brand-strong hover:underline focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45"
          >
            Send another message
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="flex flex-col gap-4">
          <h2 className="text-title">Send us a message</h2>

          <Field id="contact-name" label="Name" error={errors.name}>
            <Input
              id="contact-name"
              size="lg"
              autoComplete="name"
              maxLength={120}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? 'contact-name-error' : undefined}
              className={FIELD}
            />
          </Field>

          <Field id="contact-email" label="Email address" error={errors.email}>
            <Input
              id="contact-email"
              size="lg"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              maxLength={255}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!errors.email}
              aria-describedby={errors.email ? 'contact-email-error' : undefined}
              className={FIELD}
            />
          </Field>

          <Field id="contact-topic" label="Topic">
            <Select value={topic} onValueChange={(v) => v && setTopic(v)}>
              <SelectTrigger id="contact-topic" className={cn(FIELD, 'h-11')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONTACT_TOPIC_NAMES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>

          <Field id="contact-message" label="Message" error={errors.message}>
            <Textarea
              id="contact-message"
              rows={5}
              maxLength={5000}
              required
              placeholder={CONTACT_TOPICS[topic]}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-invalid={!!errors.message}
              aria-describedby={errors.message ? 'contact-message-error' : undefined}
              className={cn(FIELD, 'py-2.5')}
            />
          </Field>

          {(status === 'rate-limited' || status === 'send-failed') && (
            <p role="alert" className="text-body text-destructive-strong">
              {status === 'rate-limited'
                ? 'You’ve sent a few messages already. Try again in an hour, or email '
                : 'Your message didn’t send. Try again, or email '}
              <a href={`mailto:${CONTACT_EMAILS.enquiries}`} className="font-semibold underline underline-offset-4">
                {CONTACT_EMAILS.enquiries}
              </a>
              .
            </p>
          )}

          <button
            type="submit"
            disabled={status === 'sending'}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-brand px-7 text-body-lg font-semibold text-white transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45 focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <Send aria-hidden="true" className="size-4" />
            {status === 'sending' ? 'Sending…' : 'Send message'}
          </button>
        </form>
      )}
    </div>
  )
}

function Field({
  id,
  label,
  error,
  children,
}: {
  id: string
  label: string
  error?: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id} className="text-body-sm font-semibold">
        {label}
      </Label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-body-sm text-destructive-strong">
          {error}
        </p>
      )}
    </div>
  )
}
