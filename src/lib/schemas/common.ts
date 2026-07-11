import { z } from 'zod/v4'

export const customizationSchema = z.object({
  backgroundId: z.string().uuid().optional(),
  swatchId: z.string().uuid().optional(),
  fontId: z.string().uuid().optional(),
})

export type Customization = z.infer<typeof customizationSchema>

export const slugInput = z.object({ slug: z.string().min(1) })

export const slugIdInput = z.object({
  slug: z.string().min(1),
  id: z.string().uuid(),
})

export const paginationInput = z.object({
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
})
