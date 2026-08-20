import { cn } from "@/lib/utils"

// Purely decorative (aria-hidden). When a Skeleton is the entire loading state of a
// region, set aria-busy="true" on the region's container so screen readers know
// content is pending.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  )
}

export { Skeleton }
