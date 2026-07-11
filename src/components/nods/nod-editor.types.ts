import type { getActiveAssets } from '@/lib/assets.functions'

export type Background = Awaited<ReturnType<typeof getActiveAssets>>['backgrounds'][number]
export type Swatch = Awaited<ReturnType<typeof getActiveAssets>>['swatches'][number]
export type AppFont = Awaited<ReturnType<typeof getActiveAssets>>['fonts'][number]

export const ASSET_CATEGORIES = [
  { label: 'Solid', value: 'solid_color' },
  { label: 'Abstract', value: 'abstract' },
  { label: 'Textures', value: 'texture' },
  { label: 'Water palette', value: 'softwash' },
] as const

export type AssetCategory = (typeof ASSET_CATEGORIES)[number]['value']
