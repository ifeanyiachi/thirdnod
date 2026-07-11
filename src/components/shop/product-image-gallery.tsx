import { useState } from 'react'
import { Package } from 'lucide-react'
import { cn } from '@/lib/utils'

type GalleryImage = {
  id: string
  imageUrl: string
  altText: string | null
  isPrimary: boolean
}

export function ProductImageGallery({ images }: { images: GalleryImage[] }) {
  const primaryIndex = images.findIndex((i) => i.isPrimary)
  const [selected, setSelected] = useState(Math.max(primaryIndex, 0))

  if (images.length === 0) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-xl bg-muted/50">
        <Package className="size-16 text-muted-foreground/30" />
      </div>
    )
  }

  const current = images[selected]

  return (
    <div className="flex flex-col gap-3">
      <div className="overflow-hidden rounded-xl bg-muted/50">
        <img
          src={current.imageUrl}
          alt={current.altText ?? ''}
          className="aspect-square w-full object-cover"
        />
      </div>

      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {images.map((img, i) => (
            <button
              key={img.id}
              type="button"
              onClick={() => setSelected(i)}
              className={cn(
                'shrink-0 overflow-hidden rounded-lg',
                i === selected
                  ? 'ring-2'
                  : 'opacity-60 hover:opacity-100',
              )}
              style={i === selected ? { '--tw-ring-color': 'var(--brand)' } as React.CSSProperties : undefined}
            >
              <img
                src={img.imageUrl}
                alt={img.altText ?? ''}
                loading="lazy"
                decoding="async"
                className="size-16 object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
