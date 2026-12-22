import { z } from 'zod/v4'

/** platform_settings key; written by the admin panel (Content → Defaults). */
export const THEME_PRESETS_KEY = 'theme_presets'

const themePresetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** A missing part uses the platform default for that part. */
  backgroundId: z.string().nullish(),
  swatchId: z.string().nullish(),
  fontId: z.string().nullish(),
  isActive: z.boolean().default(true),
})

export type ThemePreset = z.infer<typeof themePresetSchema>

type Ids = { backgrounds: { id: string }[]; papers: { id: string }[]; fonts: { id: string }[] }

/** The active presets whose background, paper and font can all still be used. */
export function usablePresets(value: unknown, assets: Ids): ThemePreset[] {
  if (!Array.isArray(value)) return []
  const has = (list: { id: string }[], id: string | null | undefined) => !id || list.some((x) => x.id === id)
  return value.flatMap((raw) => {
    const parsed = themePresetSchema.safeParse(raw)
    if (!parsed.success) return []
    const p = parsed.data
    const ok = p.isActive && has(assets.backgrounds, p.backgroundId) && has(assets.papers, p.swatchId) && has(assets.fonts, p.fontId)
    return ok ? [p] : []
  })
}
