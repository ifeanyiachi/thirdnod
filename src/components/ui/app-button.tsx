import { Button as ButtonPrimitive } from '@base-ui/react/button'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

/**
 * The app's button (DESIGN.md, "Buttons"): always a pill, 14px semibold, 44px tall by default.
 * Pick a variant and a size; don't override height, radius, padding or text in `className`.
 * Workspace screens still use `ui/button.tsx`.
 */
const buttonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full border border-transparent font-semibold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        /** Black: account and navigation actions (nav, sign in, sign up). */
        default: 'bg-primary text-primary-foreground hover:bg-primary/85',
        /** Coral: the one main action on a screen (send, pay, save, create). */
        brand: 'bg-brand text-brand-foreground hover:bg-brand-strong',
        /** Everything beside the main action. */
        outline: 'border-border bg-card text-foreground hover:bg-muted aria-expanded:bg-muted',
        /** Quiet text actions next to a real button (Back, Keep it). */
        ghost: 'text-foreground hover:bg-muted',
        destructive: 'bg-destructive-soft text-destructive-strong hover:bg-brand-soft',
      },
      size: {
        /** Toolbars, dialog footers and rows. The hit area grows to 44px on touch screens. */
        sm: 'h-9 px-4 text-body pointer-coarse:after:absolute pointer-coarse:after:-inset-1',
        default: 'h-11 px-5 text-body',
        /** Marketing pages and the opened group card only. */
        lg: 'h-13 px-7 text-body-lg',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
)

function Button({
  className,
  variant,
  size,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
