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

const SheetContext = React.createContext<{
  titleId: string
  onOpenChange: (open: boolean) => void
  hasTitle: boolean
  registerTitle: (present: boolean) => void
}>({
  titleId: '',
  onOpenChange: () => {},
  hasTitle: false,
  registerTitle: () => {},
})

function Sheet({
  open,
  onOpenChange,
  overlayClassName,
  children,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** e.g. `bg-transparent`, when what's behind the sheet should stay clear. */
  overlayClassName?: string
  children: React.ReactNode
}) {
  const id = React.useId()
  const overlayRef = React.useRef<HTMLDivElement>(null)
  const [hasTitle, setHasTitle] = React.useState(false)
  const registerTitle = React.useCallback((present: boolean) => setHasTitle(present), [])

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
    <SheetContext.Provider value={{ titleId: `${id}-title`, onOpenChange, hasTitle, registerTitle }}>
      <div
        ref={overlayRef}
        data-slot="sheet"
        className={cn('fixed inset-0 z-50 bg-black/40', overlayClassName)}
        onClick={(e) => {
          if (e.target === e.currentTarget) onOpenChange(false)
        }}
      >
        {children}
      </div>
    </SheetContext.Provider>
  )
}

function SheetContent({
  className,
  children,
  side = 'right',
  onClose,
  'aria-label': ariaLabel,
  ...props
}: React.ComponentProps<'div'> & {
  side?: 'left' | 'right' | 'bottom'
  onClose?: () => void
}) {
  const { titleId, hasTitle } = React.useContext(SheetContext)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={ariaLabel || !hasTitle ? undefined : titleId}
      aria-label={ariaLabel}
      data-slot="sheet-content"
      className={cn(
        'fixed flex flex-col bg-background shadow-xl transition-transform duration-200 ease-out',
        side !== 'bottom' && 'top-0 bottom-0 h-full w-[280px]',
        side === 'right' && 'right-0 animate-[slide-in-right_200ms_ease-out]',
        side === 'left' && 'left-0 animate-[slide-in-left_200ms_ease-out]',
        side === 'bottom' && 'inset-x-0 bottom-0 max-h-[85dvh] rounded-t-2xl animate-[slide-in-bottom_200ms_ease-out]',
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

function SheetHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot="sheet-header"
      className={cn('space-y-1 px-5 pt-5 pb-2', className)}
      {...props}
    />
  )
}

function SheetTitle({ className, ...props }: React.ComponentProps<'h3'>) {
  const { titleId, registerTitle } = React.useContext(SheetContext)

  React.useEffect(() => {
    registerTitle(true)
    return () => registerTitle(false)
  }, [registerTitle])

  return (
    <h3
      id={titleId}
      data-slot="sheet-title"
      className={cn('text-title-sm font-bold text-foreground', className)}
      {...props}
    />
  )
}

export { Sheet, SheetContent, SheetHeader, SheetTitle }
