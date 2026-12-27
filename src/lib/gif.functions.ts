import { z } from 'zod/v4'
import { createServerFn } from '@tanstack/react-start'
import { ensureSession } from './auth.functions'
import { rateLimit } from './rate-limit'

type TenorResult = {
  id: string
  url: string
  preview: string
  width: number
  height: number
}

/** Tenor gives us a shared quota. Only signed-in screens have the picker. */
async function ensureCanSearch() {
  const { user } = await ensureSession()
  const { ok } = await rateLimit({ name: 'gif-search', key: user.id, limit: 60, windowMs: 60_000 })
  if (!ok) throw new Error('Too many searches. Please wait a minute.')
}

type TenorResponse = {
  results: TenorResult[]
  next: string | null
}

function mapTenorResults(
  results: Array<{
    id: string
    media_formats: Record<string, { url: string; dims: [number, number] }>
  }>,
): TenorResult[] {
  return results.map((r) => {
    const gif = r.media_formats.gif ?? r.media_formats.mediumgif
    const preview = r.media_formats.tinygif ?? r.media_formats.nanogif ?? gif
    return {
      id: r.id,
      url: gif?.url ?? '',
      preview: preview?.url ?? '',
      width: gif?.dims?.[0] ?? 200,
      height: gif?.dims?.[1] ?? 200,
    }
  })
}

const searchGifsSchema = z.object({
  query: z.string().min(1).max(100),
  limit: z.number().int().min(1).max(30).default(20),
  pos: z.string().max(200).optional(),
})

export const searchGifs = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => searchGifsSchema.parse(data))
  .handler(async ({ data }): Promise<TenorResponse> => {
    await ensureCanSearch()
    const key = process.env.TENOR_API_KEY
    if (!key) return { results: [], next: null }

    const params = new URLSearchParams({
      q: data.query,
      key,
      client_key: 'thirdnod',
      limit: String(data.limit),
      media_filter: 'gif,tinygif,nanogif,mediumgif',
    })
    if (data.pos) params.set('pos', data.pos)

    const res = await fetch(
      `https://tenor.googleapis.com/v2/search?${params.toString()}`,
    )
    if (!res.ok) return { results: [], next: null }

    const json = await res.json()
    return {
      results: mapTenorResults(json.results ?? []),
      next: json.next || null,
    }
  })

const trendingGifsSchema = z.object({
  limit: z.number().int().min(1).max(30).default(20),
})

export const getTrendingGifs = createServerFn({ method: 'GET' })
  .inputValidator((data: unknown) => trendingGifsSchema.parse(data))
  .handler(async ({ data }): Promise<TenorResponse> => {
    await ensureCanSearch()
    const key = process.env.TENOR_API_KEY
    if (!key) return { results: [], next: null }

    const params = new URLSearchParams({
      key,
      client_key: 'thirdnod',
      limit: String(data.limit),
      media_filter: 'gif,tinygif,nanogif,mediumgif',
    })

    const res = await fetch(
      `https://tenor.googleapis.com/v2/featured?${params.toString()}`,
    )
    if (!res.ok) return { results: [], next: null }

    const json = await res.json()
    return {
      results: mapTenorResults(json.results ?? []),
      next: json.next || null,
    }
  })
