import { z } from 'zod/v4'

export const customizationSchema = z.object({
  backgroundId: z.uuid().optional(),
  // The persisted key remains swatchId for compatibility; it selects a paper row.
  swatchId: z.uuid().optional(),
  fontId: z.uuid().optional(),
})

export type Customization = z.infer<typeof customizationSchema>

export const slugInput = z.object({ slug: z.string().min(1) })

export const slugIdInput = z.object({
  slug: z.string().min(1),
  id: z.uuid(),
})

export const paginationInput = z.object({
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
})
