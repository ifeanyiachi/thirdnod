import type { CoverDesign, CoverFont, GroupCoverData } from '@/lib/group-cover'
import { cn } from '@/lib/utils'
import { CoverBackground } from './group-cover'

/** The organizer's cover choices as stored on `group_nods`. */
export type CoverChoice = {
  designId: string | null
  accent: string | null
  fontId: string | null
  photoUrl: string | null
}

export type CoverOptions = {
  designs: CoverDesign[]
  fonts: CoverFont[]
}

/** Turns stored choices into what <NodCover /> draws, using the picker's options. */
export function coverFromChoice(choice: CoverChoice, options: CoverOptions): GroupCoverData {
  const design = options.designs.find((d) => d.id === choice.designId) ?? null
  return {
    designId: design?.id ?? null,
    pattern: design?.pattern ?? null,
    imageUrl: design?.pattern ? null : (design?.imageUrl ?? null),
    accent: choice.accent ?? design?.accent ?? null,
    font: options.fonts.find((f) => f.id === choice.fontId) ?? null,
    photoUrl: choice.photoUrl,
  }
}

/** A design as a small swatch, in the given accent. */
export function DesignSwatch({ design, accent, className }: { design: CoverDesign; accent: string | null; className?: string }) {
  return (
    <span
      className={cn('relative isolate block overflow-hidden', className)}
      style={{ '--cover-accent': accent ?? design.accent ?? '#c2553a' } as React.CSSProperties}
    >
      <CoverBackground
        cover={{ designId: design.id, pattern: design.pattern, imageUrl: design.imageUrl, accent: null, font: null, photoUrl: null }}
      />
    </span>
  )
}
