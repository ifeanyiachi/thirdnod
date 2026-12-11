import { cn } from '@/lib/utils'

const REACTIONS = [
  { emoji: '❤️', label: 'Love' },
  { emoji: '😊', label: 'Smile' },
  { emoji: '🎉', label: 'Celebrate' },
  { emoji: '👏', label: 'Clap' },
  { emoji: '🙏', label: 'Thanks' },
  { emoji: '😍', label: 'Heart Eyes' },
] as const

export function ReactionPicker({
  userReactions,
  onToggle,
  onClose,
}: {
  userReactions: string[]
  onToggle: (emoji: string) => void
  onClose: () => void
}) {
  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} />
      <div className="absolute bottom-full left-0 z-20 mb-1.5 flex items-center gap-0.5 rounded-full border border-border bg-white px-1.5 py-1 shadow-lg">
        {REACTIONS.map((r) => {
          const active = userReactions.includes(r.emoji)
          return (
            <button
              key={r.emoji}
              type="button"
              onClick={() => onToggle(r.emoji)}
              title={r.label}
              className={cn(
                'flex size-8 items-center justify-center rounded-full text-body-lg transition-transform hover:scale-125',
                active && 'bg-brand/10',
              )}
            >
              {r.emoji}
            </button>
          )
        })}
      </div>
    </>
  )
}
