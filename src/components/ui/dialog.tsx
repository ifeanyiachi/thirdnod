import * as React from 'react'
import { cn } from '@/lib/utils'
import { X } from 'lucide-react'
import { useScrollLock, useInertBackground } from '@/components/ui/overlay-utils'

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

function useFocusTrap(containerRef: React.RefObject<HTMLElement | null>, active: boolean) {
  React.useEffect(() => {
    if (!active) return
    const container = containerRef.current
    if (!container) return

    const previouslyFocused = document.activeElement as HTMLElement | null

    function focusables(): HTMLElement[] {
      return Array.from(container!.querySelectorAll<HTMLElement>(FOCUSABLE))
    }
    const first = focusables()[0]
    first?.focus()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== 'Tab') return
      const els = focusables()
      if (!els.length) return
      const firstEl = els[0]
      const lastEl = els[els.length - 1]

      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault()
        lastEl.focus()
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault()
        firstEl.focus()
      }
    }

    container.addEventListener('keydown', onKeyDown)
    return () => {
      container.removeEventListener('keydown', onKeyDown)
      previouslyFocused?.focus()
    }
  }, [active, containerRef])
}

const DialogContext = React.createContext<{
  titleId: string
  descriptionId: string
  onOpenChange: (open: boolean) => void
  hasTitle: boolean
  hasDescription: boolean
  registerTitle: (present: boolean) => void
  registerDescription: (present: boolean) => void
}>({
  titleId: '',
  descriptionId: '',
  onOpenChange: () => {},
  hasTitle: false,
  hasDescription: false,
  registerTitle: () => {},
  registerDescription: () => {},
})

function Dialog({
  open,
  onOpenChange,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: React.ReactNode
}) {
  const id = React.useId()
  const overlayRef = React.useRef<HTMLDivElement>(null)
  const [hasTitle, setHasTitle] = React.useState(false)
  const [hasDescription, setHasDescription] = React.useState(false)
  const registerTitle = React.useCallback((present: boolean) => setHasTitle(present), [])
  const registerDescription = React.useCallback((present: boolean) => setHasDescription(present), [])

  useScrollLock(open)
  useInertBackground(overlayRef, open)

  React.useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onOpenChange(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, onOpenChange])

  useFocusTrap(overlayRef, open)

  if (!open) return null

  return (
    <DialogContext.Provider
      value={{
        titleId: `${id}-title`,
        descriptionId: `${id}-desc`,
        onOpenChange,
        hasTitle,
        hasDescription,
        registerTitle,
        registerDescription,
      }}
    >
      <div
        ref={overlayRef}
        data-slot="dialog"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
        onClick={(e) => {
          if (e.target === e.currentTarget) onOpenChange(false)
        }}
      >
        {children}
      </div>
    </DialogContext.Provider>
  )
}

function DialogContent({
  className,
  children,
  onClose,
  ...props
}: React.ComponentProps<'div'> & { onClose?: () => void }) {
  const { titleId, descriptionId, hasTitle, hasDescription } = React.useContext(DialogContext)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={hasTitle ? titleId : undefined}
      aria-describedby={hasDescription ? descriptionId : undefined}
      data-slot="dialog-content"
      className={cn(
        'relative mx-4 w-full max-w-md rounded-2xl bg-card p-6 shadow-xl',
        className,
      )}
      {...props}
    >
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-4 top-4 text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" />
        </button>
      )}
      {children}
    </div>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-header"
      className={cn('space-y-1', className)}
      {...props}
    />
  )
}

function DialogTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  const { titleId, registerTitle } = React.useContext(DialogContext)

  React.useEffect(() => {
    registerTitle(true)
    return () => registerTitle(false)
  }, [registerTitle])

  return (
    <h3
      id={titleId}
      data-slot="dialog-title"
      className={cn('font-heading text-lg font-normal text-foreground', className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<'p'>) {
  const { descriptionId, registerDescription } = React.useContext(DialogContext)

  React.useEffect(() => {
    registerDescription(true)
    return () => registerDescription(false)
  }, [registerDescription])

  return (
    <p
      id={descriptionId}
      data-slot="dialog-description"
      className={cn('text-sm text-muted-foreground', className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn('flex justify-end gap-2 pt-4', className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
}
