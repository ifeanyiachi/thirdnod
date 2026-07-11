import { useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { useClickOutside } from '@/lib/hooks/use-click-outside'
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
  const ref = useRef<HTMLDivElement>(null)
  useClickOutside(ref, onClose)

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={onToggle}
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

      {open && (
        <div className="absolute left-0 top-full z-20 mt-2 w-[300px] overflow-hidden rounded-2xl border border-border/60 bg-white shadow-xl md:w-[380px]">
          {renderDropdown()}
        </div>
      )}
    </div>
  )
}
