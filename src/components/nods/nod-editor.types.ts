import type { getActiveAssets } from '@/lib/assets.functions'

export type Background = Awaited<ReturnType<typeof getActiveAssets>>['backgrounds'][number]
export type Swatch = Awaited<ReturnType<typeof getActiveAssets>>['swatches'][number]
export type AppFont = Awaited<ReturnType<typeof getActiveAssets>>['fonts'][number]
