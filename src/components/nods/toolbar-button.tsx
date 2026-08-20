import { ChevronDown } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export function ToolbarButton({
  label,
  icon,
  open,
  onToggle,
  onClose,
  renderDropdown,
}: {
  label: string
  icon: React.ReactNode
  open: boolean
  onToggle: () => void
  onClose: () => void
  renderDropdown: () => React.ReactNode
}) {
  // Keep the parent's controlled/coordinated open state: Base UI requesting open
  // maps to onToggle (which also closes sibling toolbar popovers); requesting
  // close maps to onClose.
  return (
    <Popover open={open} onOpenChange={(next) => (next ? onToggle() : onClose())}>
      <PopoverTrigger
        render={
          <button
            type="button"
            className={cn(
              'flex items-center gap-1.5 rounded-full px-1.5 py-1 transition-all',
              open ? 'bg-foreground/8' : 'hover:bg-foreground/5',
            )}
          >
            <span className="flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-foreground/15">
              {icon}
            </span>
            <span className="text-[11px] font-medium text-foreground/70">{label}</span>
            <ChevronDown className={cn('size-3 text-foreground/40 transition-transform', open && 'rotate-180')} />
          </button>
        }
      />
      <PopoverContent
        align="start"
        sideOffset={8}
        className="w-[300px] overflow-hidden rounded-2xl border border-border/60 bg-white p-0 shadow-xl ring-0 md:w-[380px]"
      >
        {renderDropdown()}
      </PopoverContent>
    </Popover>
  )
}
