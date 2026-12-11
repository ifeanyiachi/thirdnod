import * as React from 'react'

import { Avatar, type avatarVariants } from '@/components/ui/avatar'
import { cn } from '@/lib/utils'
import type { VariantProps } from 'class-variance-authority'

type AvatarSize = VariantProps<typeof avatarVariants>['size']

/**
 * UserRow — avatar + name over an optional subtitle, with an optional trailing
 * slot (menu, badge, points). The shared building block for member/user list
 * rows across the app. Self-contained flex container; pass `className` to add
 * padding/border/hover from the call site.
 */
export function UserRow({
  src,
  name,
  subtitle,
  size = 'md',
  trailing,
  className,
  nameClassName,
}: {
  src?: string | null
  name: string | null
  subtitle?: React.ReactNode
  size?: AvatarSize
  trailing?: React.ReactNode
  className?: string
  nameClassName?: string
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2.5', className)}>
      <Avatar src={src} name={name} size={size} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-body font-medium text-foreground', nameClassName)}>
          {name}
        </p>
        {subtitle != null && subtitle !== '' && (
          <p className="truncate text-caption text-muted-foreground">{subtitle}</p>
        )}
      </div>
      {trailing}
    </div>
  )
}

const SKELETON_SIZE: Record<
  NonNullable<AvatarSize>,
  { circle: string; gap: string; bar: string }
> = {
  xs: { circle: 'size-5', gap: 'gap-2', bar: 'h-3' },
  sm: { circle: 'size-7', gap: 'gap-2.5', bar: 'h-3.5' },
  md: { circle: 'size-8', gap: 'gap-3', bar: 'h-4' },
  lg: { circle: 'size-10', gap: 'gap-3', bar: 'h-4' },
  xl: { circle: 'size-20', gap: 'gap-3', bar: 'h-4' },
}

/**
 * UserRowSkeleton — loading placeholder mirroring UserRow: a round avatar
 * circle beside a flex-1 label bar, repeated `count` times. `rowClassName`
 * styles each row (e.g. a card wrap); `className` styles the list container.
 */
export function UserRowSkeleton({
  count = 3,
  size = 'md',
  className,
  rowClassName,
}: {
  count?: number
  size?: AvatarSize
  className?: string
  rowClassName?: string
}) {
  const s = SKELETON_SIZE[size ?? 'md']
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className={cn('flex animate-pulse items-center', s.gap, rowClassName)}>
          <div className={cn('shrink-0 rounded-full bg-muted', s.circle)} />
          <div className={cn('flex-1 rounded bg-muted', s.bar)} />
        </div>
      ))}
    </div>
  )
}
