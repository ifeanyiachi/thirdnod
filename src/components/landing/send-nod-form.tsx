import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { cn } from '@/lib/utils'

/**
 * "Who do you want to thank?" name input. Opens the composer with the name
 * prefilled; guests are asked for an account only when they send.
 */
export function SendNodForm({
  id,
  placeholder,
  className,
  inputRef,
  onNameChange,
}: {
  id: string
  placeholder: string
  className?: string
  inputRef?: React.Ref<HTMLInputElement>
  onNameChange?: (name: string) => void
}) {
  const navigate = useNavigate()
  const [name, setName] = useState('')

  function handleSubmit(e: React.SyntheticEvent<HTMLFormElement>) {
    e.preventDefault()
    void navigate({
      to: '/nods/new',
      search: { draftId: undefined, fromCart: undefined, recipientName: name.trim() || undefined, recipientEmail: undefined },
    })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        'flex w-full max-w-[520px] flex-wrap gap-2 rounded-[28px] border border-brand-edge bg-white p-2 sm:rounded-full',
        className,
      )}
    >
      <label htmlFor={id} className="sr-only">
        Who do you want to thank?
      </label>
      <input
        ref={inputRef}
        id={id}
        type="text"
        maxLength={255}
        autoComplete="off"
        placeholder={placeholder}
        value={name}
        onChange={(e) => {
          setName(e.target.value)
          onNameChange?.(e.target.value)
        }}
        className="h-[52px] min-w-0 flex-[1_1_200px] rounded-full bg-transparent px-[18px] text-body-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/45"
      />
      <button
        type="submit"
        className="inline-flex h-[52px] flex-[1_1_auto] items-center justify-center whitespace-nowrap rounded-full bg-brand px-[26px] text-body-lg font-semibold text-white transition-colors hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-brand/45 focus-visible:ring-offset-2 sm:flex-none"
      >
        Send a nod
      </button>
    </form>
  )
}
