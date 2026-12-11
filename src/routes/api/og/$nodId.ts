import { createFileRoute } from '@tanstack/react-router'
import satori from 'satori'
import sharp from 'sharp'
import { eq, and, or, isNull } from 'drizzle-orm'
import { db } from '@/lib/db'
import {
  nods,
  nodRecipients,
  designAssets,
  fonts,
  nodSwatches,
} from '@/lib/db/schema'

import { readNodCustomization } from '@/lib/nod.types'

type NodData = {
  messageBody: string
  summary: string | null
  recipientName: string | null
  bgColor: string | null
  fontFamily: string
  fontFileUrl: string | null
}

const BRAND_CORAL = '#fde8da'
const BRAND_ACCENT = '#c84b31'
// The brand face (DESIGN.md). Satori needs static TTF, so each weight is fetched separately.
const DEFAULT_FONT_FAMILY = 'Plus Jakarta Sans'
const OG_WIDTH = 1200
const OG_HEIGHT = 630
const MAX_MESSAGE_LENGTH = 200

const FONT_CACHE_MAX = 20
const fontCache = new Map<string, ArrayBuffer>()

async function fetchFontData(url: string): Promise<ArrayBuffer> {
  const cached = fontCache.get(url)
  if (cached) return cached

  const response = await fetch(url, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Failed to fetch font: ${response.status}`)
  const buffer = await response.arrayBuffer()
  if (fontCache.size >= FONT_CACHE_MAX) {
    const oldest = fontCache.keys().next().value!
    fontCache.delete(oldest)
  }
  fontCache.set(url, buffer)
  return buffer
}

async function getGoogleFontUrl(family: string, weight: 400 | 600 = 400): Promise<string> {
  // Google Fonts CSS API returns @font-face with the font file URL. Satori can't read woff2, and any
  // browser user-agent (even an old Chrome) now gets woff2 split into subsets; a plain fetch with
  // no browser user-agent gets a single TTF.
  const cssUrl = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${weight}&display=swap`
  const response = await fetch(cssUrl, { signal: AbortSignal.timeout(5000) })
  if (!response.ok) throw new Error(`Failed to fetch Google Fonts CSS`)
  const css = await response.text()

  // Extract the first font URL from the CSS
  const urlMatch = css.match(/src:\s*url\(([^)]+)\)/)
  if (!urlMatch) throw new Error('Could not parse font URL from Google Fonts CSS')
  return urlMatch[1]
}

async function loadFonts(
  nodData: NodData,
): Promise<{ name: string; data: ArrayBuffer; weight: 400 | 600; style: 'normal' }[]> {
  const fonts: { name: string; data: ArrayBuffer; weight: 400 | 600; style: 'normal' }[] = []

  // Always load the brand font (regular + semibold) as the default / branding font
  try {
    for (const weight of [400, 600] as const) {
      const data = await fetchFontData(await getGoogleFontUrl(DEFAULT_FONT_FAMILY, weight))
      fonts.push({ name: DEFAULT_FONT_FAMILY, data, weight, style: 'normal' })
    }
  } catch {
    // If the brand font fails to load, we still need at least one font
    // Satori will error without any font data
    throw new Error('Failed to load default font')
  }

  // Load the nod's custom font if it's a Google Font and different from the brand font
  if (
    nodData.fontFileUrl &&
    nodData.fontFamily !== DEFAULT_FONT_FAMILY
  ) {
    try {
      if (nodData.fontFileUrl.startsWith('google:')) {
        const family = nodData.fontFileUrl.slice('google:'.length)
        const url = await getGoogleFontUrl(family)
        const data = await fetchFontData(url)
        fonts.push({ name: nodData.fontFamily, data, weight: 400, style: 'normal' })
      } else {
        // Direct URL font file
        const data = await fetchFontData(nodData.fontFileUrl)
        fonts.push({ name: nodData.fontFamily, data, weight: 400, style: 'normal' })
      }
    } catch {
      // Fall back to the brand font if the custom font fails
    }
  }

  return fonts
}

function truncateMessage(message: string, maxLength: number): string {
  if (message.length <= maxLength) return message
  return message.slice(0, maxLength).trimEnd() + '...'
}

function buildOgJsx(nodData: NodData) {
  const bgColor = nodData.bgColor || BRAND_CORAL
  const messageFontFamily = nodData.fontFamily || DEFAULT_FONT_FAMILY
  const truncatedMessage = truncateMessage(nodData.messageBody, MAX_MESSAGE_LENGTH)

  return {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: OG_WIDTH,
        height: OG_HEIGHT,
        backgroundColor: bgColor,
        padding: '60px',
        position: 'relative',
      },
      children: [
        // Recipient name
        nodData.recipientName
          ? {
              type: 'div',
              props: {
                style: {
                  display: 'flex',
                  fontSize: '22px',
                  color: '#555555',
                  fontFamily: DEFAULT_FONT_FAMILY,
                  marginBottom: '24px',
                },
                children: `For ${nodData.recipientName}`,
              },
            }
          : null,
        // Message card
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(255, 255, 255, 0.92)',
              borderRadius: '24px',
              padding: '48px 56px',
              maxWidth: '900px',
              boxShadow: '0 4px 24px rgba(0, 0, 0, 0.08)',
            },
            children: [
              // Message text
              {
                type: 'div',
                props: {
                  style: {
                    display: 'flex',
                    fontSize: '28px',
                    lineHeight: '1.5',
                    color: '#1a1a1a',
                    fontFamily: messageFontFamily,
                    textAlign: 'center',
                    wordBreak: 'break-word',
                  },
                  children: truncatedMessage,
                },
              },
              // Summary
              nodData.summary
                ? {
                    type: 'div',
                    props: {
                      style: {
                        display: 'flex',
                        fontSize: '18px',
                        color: '#888888',
                        fontFamily: DEFAULT_FONT_FAMILY,
                        fontStyle: 'italic',
                        marginTop: '20px',
                        textAlign: 'center',
                      },
                      children: `"${nodData.summary}"`,
                    },
                  }
                : null,
            ].filter(Boolean),
          },
        },
        // Branding
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              alignItems: 'center',
              position: 'absolute',
              bottom: '32px',
              right: '40px',
              fontSize: '20px',
              fontFamily: DEFAULT_FONT_FAMILY,
              color: BRAND_ACCENT,
              fontWeight: 600,
            },
            children: [
              // Heart icon as text
              {
                type: 'span',
                props: {
                  style: { marginRight: '6px', fontSize: '18px', color: '#ef4444' },
                  children: '❤',
                },
              },
              'Thirdnod',
            ],
          },
        },
      ].filter(Boolean),
    },
  }
}

function buildFallbackJsx() {
  return {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        width: OG_WIDTH,
        height: OG_HEIGHT,
        backgroundColor: BRAND_CORAL,
        padding: '60px',
      },
      children: [
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              fontSize: '56px',
              fontFamily: DEFAULT_FONT_FAMILY,
              fontWeight: 600,
              color: BRAND_ACCENT,
              marginBottom: '16px',
            },
            children: 'Thirdnod',
          },
        },
        {
          type: 'div',
          props: {
            style: {
              display: 'flex',
              fontSize: '24px',
              fontFamily: DEFAULT_FONT_FAMILY,
              color: '#666666',
            },
            children: 'Send heartfelt nods to the people you love',
          },
        },
      ],
    },
  }
}

async function fetchNodData(nodId: string): Promise<NodData | null> {
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
  const identifierFilter = uuidRe.test(nodId)
    ? or(eq(nods.slug, nodId), eq(nods.id, nodId))
    : eq(nods.slug, nodId)

  const [nod] = await db
    .select({
      id: nods.id,
      messageBody: nods.messageBody,
      summary: nods.summary,
      customization: nods.customization,
    })
    .from(nods)
    .where(
      and(
        identifierFilter,
        eq(nods.status, 'published'),
        isNull(nods.deletedAt),
      ),
    )

  if (!nod) return null

  const [recipient] = await db
    .select({ recipientName: nodRecipients.recipientName })
    .from(nodRecipients)
    .where(eq(nodRecipients.nodId, nod.id))

  const cust = readNodCustomization(nod.customization)

  const [bg, _swatch, font] = await Promise.all([
    cust.backgroundId
      ? db
          .select({ colorHex: designAssets.colorHex, fileUrl: designAssets.fileUrl })
          .from(designAssets)
          .where(eq(designAssets.id, cust.backgroundId))
          .then((r) => r[0] ?? null)
      : null,
    cust.swatchId
      ? db
          .select({ previewUrl: nodSwatches.previewUrl })
          .from(nodSwatches)
          .where(eq(nodSwatches.id, cust.swatchId))
          .then((r) => r[0] ?? null)
      : null,
    cust.fontId
      ? db
          .select({ familyName: fonts.familyName, fileUrl: fonts.fileUrl })
          .from(fonts)
          .where(eq(fonts.id, cust.fontId))
          .then((r) => r[0] ?? null)
      : null,
  ])

  return {
    messageBody: nod.messageBody,
    summary: nod.summary,
    recipientName: recipient?.recipientName ?? null,
    bgColor: bg?.colorHex ?? null,
    fontFamily: font?.familyName ?? DEFAULT_FONT_FAMILY,
    fontFileUrl: font?.fileUrl ?? null,
  }
}

async function generateOgImage(nodId: string): Promise<Uint8Array> {
  const nodData = await fetchNodData(nodId)

  const jsx = nodData ? buildOgJsx(nodData) : buildFallbackJsx()

  const fontData = nodData
    ? await loadFonts(nodData)
    : await loadFonts({
        messageBody: '',
        summary: null,
        recipientName: null,
        bgColor: null,
        fontFamily: DEFAULT_FONT_FAMILY,
        fontFileUrl: null,
      })

  const svg = await satori(jsx as React.ReactNode, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts: fontData,
  })

  const png = await sharp(Buffer.from(svg)).png({ quality: 90 }).toBuffer()
  return new Uint8Array(png.buffer, png.byteOffset, png.byteLength)
}

export const Route = createFileRoute('/api/og/$nodId')({
  server: {
    handlers: {
      GET: async ({ params }: { params: { nodId: string }; request: Request }) => {
        try {
          const png = await generateOgImage(params.nodId)

          return new Response(png as unknown as BodyInit, {
            headers: {
              'Content-Type': 'image/png',
              'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
            },
          })
        } catch (error) {
          console.error('OG image generation failed:', error)

          // Attempt fallback image
          try {
            const brandData = await fetchFontData(await getGoogleFontUrl(DEFAULT_FONT_FAMILY))

            const svg = await satori(buildFallbackJsx() as React.ReactNode, {
              width: OG_WIDTH,
              height: OG_HEIGHT,
              fonts: [{ name: DEFAULT_FONT_FAMILY, data: brandData, weight: 400, style: 'normal' as const }],
            })

            const pngBuf = await sharp(Buffer.from(svg)).png({ quality: 90 }).toBuffer()
            const png = new Uint8Array(pngBuf.buffer, pngBuf.byteOffset, pngBuf.byteLength)

            return new Response(png as unknown as BodyInit, {
              headers: {
                'Content-Type': 'image/png',
                'Cache-Control': 'public, max-age=3600',
              },
            })
          } catch {
            return new Response('Internal Server Error', { status: 500 })
          }
        }
      },
    },
  },
})
