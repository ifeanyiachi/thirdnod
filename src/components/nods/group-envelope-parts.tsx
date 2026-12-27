import { Check } from 'lucide-react'
import type { getPublishedGroupNod } from '@/lib/group-publish.functions'
import type { NodPaper } from '@/components/pinboard/design'
import { cn } from '@/lib/utils'
import { buttonVariants } from '@/components/ui/app-button'

export type EnvelopeData = NonNullable<Awaited<ReturnType<typeof getPublishedGroupNod>>>
export type EnvelopeCard = EnvelopeData['cards'][number]
/** A card with what every screen needs to draw it. */
export type EnvelopeNod = EnvelopeCard & {
  name: string
  ground: React.CSSProperties
  paper: NodPaper
  ink: string
  read: boolean
  open: () => void
}

export const lightButton = cn(buttonVariants({ size: 'lg' }), 'bg-white text-foreground hover:bg-white/90')
export const darkButton = buttonVariants({ size: 'lg' })
export const lineButton = cn(buttonVariants({ size: 'lg' }), 'border-2 border-current bg-transparent text-current hover:bg-current/10')
/** One tile per nod in its sender's colour, ticked once read. */
export function NodTiles({ nods, excerpts = false }: { nods: EnvelopeNod[]; excerpts?: boolean }) {
  return (
    <ul className="m-0 grid list-none grid-cols-2 gap-2.5 p-0 sm:grid-cols-[repeat(auto-fill,minmax(188px,1fr))] lg:gap-3.5">
      {nods.map((n) => (
        <li key={n.nodId}>
          <button
            type="button"
            onClick={n.open}
            aria-label={`${n.name}, ${n.read ? 'read' : 'not read yet'}`}
            className={cn('flex min-h-13 w-full flex-col justify-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-left', excerpts && 'lg:h-26 lg:justify-between')}
            style={n.ground}
          >
            <span className="flex w-full items-center justify-between gap-2 text-body-lg font-semibold">
              <span className="truncate">{n.name}</span>
              {n.read && <Check aria-hidden="true" className="size-4 shrink-0" />}
            </span>
            {excerpts && <span className="hidden text-body-sm lg:line-clamp-2">{n.messageBody}</span>}
          </button>
        </li>
      ))}
    </ul>
  )
}
