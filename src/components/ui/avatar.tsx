import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { User } from "lucide-react"

import { cn } from "@/lib/utils"

const avatarVariants = cva(
  "relative inline-flex shrink-0 items-center justify-center rounded-full bg-muted object-cover",
  {
    variants: {
      size: {
        xs: "size-5 text-micro [&_svg]:size-3",
        sm: "size-7 text-caption [&_svg]:size-3.5",
        md: "size-8 text-body [&_svg]:size-4",
        lg: "size-10 text-body-lg [&_svg]:size-5",
        xl: "size-20 text-title-lg [&_svg]:size-8 font-normal",
      },
    },
    defaultVariants: {
      size: "md",
    },
  }
)

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }
  return (parts[0]?.[0] ?? "").toUpperCase()
}

function Avatar({
  src,
  alt,
  name,
  size,
  ring,
  className,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> &
  VariantProps<typeof avatarVariants> & {
    src?: string | null
    alt?: string
    name?: string | null
    ring?: boolean
  }) {
  const [imgError, setImgError] = React.useState(false)

  React.useEffect(() => {
    setImgError(false)
  }, [src])

  const showImage = src && !imgError
  const initials = name ? getInitials(name) : null

  return (
    <div
      data-slot="avatar"
      className={cn(
        avatarVariants({ size }),
        ring && "ring-1 ring-border",
        className
      )}
      {...props}
    >
      {showImage ? (
        <img
          src={src}
          alt={alt ?? name ?? ""}
          className="size-full rounded-full object-cover"
          onError={() => setImgError(true)}
        />
      ) : initials ? (
        <span className="font-medium text-muted-foreground">{initials}</span>
      ) : (
        <User className="text-muted-foreground" />
      )}
    </div>
  )
}

export { Avatar, avatarVariants, getInitials }
