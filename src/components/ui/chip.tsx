import { cva } from 'class-variance-authority'

/**
 * Chips (DESIGN.md, "Chips"): filters, suggestions and single choices. Smaller than any button, so the
 * two never read as the same thing. On touch screens the hit area grows without the chip growing.
 *
 *   <button type="button" aria-pressed={on} className={chipVariants({ selected: on })}>
 */
export const chipVariants = cva(
  "relative inline-flex h-7 max-w-full shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 text-caption font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-50 pointer-coarse:after:absolute pointer-coarse:after:-inset-x-0.5 pointer-coarse:after:-inset-y-2 [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
  {
    variants: {
      /** `gather`: group cards, in the occasion's colour. `inverse`: on a coloured section. */
      tone: { default: '', gather: '', inverse: 'focus-visible:ring-white' },
      selected: { true: '', false: '' },
    },
    compoundVariants: [
      { tone: 'default', selected: false, className: 'border-border bg-card text-foreground hover:bg-muted' },
      { tone: 'default', selected: true, className: 'border-brand bg-brand-soft text-brand-strong' },
      { tone: 'gather', selected: false, className: 'border-gather-seat-dim bg-gather-card text-gather-ink hover:border-gather-accent/40' },
      { tone: 'gather', selected: true, className: 'border-gather-accent bg-gather-accent text-white' },
      { tone: 'inverse', selected: false, className: 'border-white/45 bg-white/10 text-white hover:bg-white hover:text-brand-strong' },
      { tone: 'inverse', selected: true, className: 'border-white bg-white text-brand-strong' },
    ],
    defaultVariants: { tone: 'default', selected: false },
  },
)
