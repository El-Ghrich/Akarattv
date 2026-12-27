import { readFile } from 'node:fs/promises'
import path from 'node:path'

import sharp from 'sharp'

import { OG_BACKGROUND, OG_CONTENT_TYPE, OG_SIZE } from './theme'

/**
 * Share images are deliberately simple: the logo alone for every non-article
 * page, and the article hero alone for article pages. No generated text cards.
 */
const LOGO_SVG = path.join(process.cwd(), 'public', 'logo-green.svg')
const MAX_HERO_BYTES = 8 * 1024 * 1024
const HERO_TIMEOUT_MS = 4_000

const headers = {
  'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
}

let cachedLogo: Buffer | undefined

const logoImage = async (): Promise<Buffer> => {
  if (cachedLogo) return cachedLogo

  const svg = await readFile(LOGO_SVG)
  const logo = await sharp(svg)
    .resize(460, 460, { fit: 'inside' })
    .png()
    .toBuffer()

  cachedLogo = await sharp({
    create: {
      width: OG_SIZE.width,
      height: OG_SIZE.height,
      channels: 4,
      background: OG_BACKGROUND,
    },
  })
    .composite([{ input: logo, gravity: 'centre' }])
    .png()
    .toBuffer()

  return cachedLogo
}

const pngResponse = (png: Buffer): Response =>
  new Response(new Uint8Array(png), {
    headers: { ...headers, 'Content-Type': OG_CONTENT_TYPE },
  })

export const renderLogoOgImage = async (): Promise<Response> => pngResponse(await logoImage())

type HeroImage = { buffer: Buffer; contentType?: null | string }

const fetchHero = async (url: string): Promise<HeroImage> => {
  const response = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(HERO_TIMEOUT_MS),
  })

  if (!response.ok) throw new Error(`Hero image responded with ${response.status}`)

  const buffer = Buffer.from(await response.arrayBuffer())
  if (buffer.byteLength > MAX_HERO_BYTES) throw new Error('Hero image is too large')

  return { buffer, contentType: response.headers.get('content-type') }
}

/**
 * Crops the article hero to the standard social card size. Any missing or
 * broken image falls back to the logo card so shares never show a broken image.
 */
export const renderArticleOgImage = async (
  imageURL?: string,
  fetchImage: (url: string) => Promise<HeroImage> = fetchHero,
): Promise<Response> => {
  if (imageURL) {
    try {
      const { buffer } = await fetchImage(imageURL)
      const png = await sharp(buffer)
        .rotate()
        .resize(OG_SIZE.width, OG_SIZE.height, { fit: 'cover', position: 'centre' })
        .png()
        .toBuffer()

      return pngResponse(png)
    } catch {
      // Fall through to the logo card.
    }
  }

  return renderLogoOgImage()
}
