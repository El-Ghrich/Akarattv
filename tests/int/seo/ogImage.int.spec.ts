// @vitest-environment node

import { readFile } from 'node:fs/promises'

import sharp from 'sharp'
import { describe, expect, it, vi } from 'vitest'

import {
  renderArticleOgImage,
  renderLogoOgImage,
} from '@/features/seo/components/ogImage/serve'
import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE } from '@/features/seo/components/ogImage/theme'

const pngBuffer = async (color = '#0f2e04') =>
  sharp({ create: { width: 1600, height: 900, channels: 3, background: color } })
    .png()
    .toBuffer()

const responseMeta = async (response: Response) => {
  const bytes = Buffer.from(await response.arrayBuffer())
  const metadata = await sharp(bytes).metadata()

  return { bytes, metadata }
}

describe('logo-only OG image', () => {
  it('returns a 1200x630 PNG with only the logo and no text', async () => {
    const response = await renderLogoOgImage()
    const { bytes, metadata } = await responseMeta(response)

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe(OG_CONTENT_TYPE)
    expect(response.headers.get('cache-control')).toContain('max-age=3600')
    expect(metadata.format).toBe('png')
    expect(metadata.width).toBe(OG_SIZE.width)
    expect(metadata.height).toBe(OG_SIZE.height)
    expect(bytes.byteLength).toBeGreaterThan(1000)
  })

  it('reuses the cached logo buffer on subsequent requests', async () => {
    const first = await renderLogoOgImage()
    const second = await renderLogoOgImage()

    expect(Buffer.from(await first.arrayBuffer())).toEqual(Buffer.from(await second.arrayBuffer()))
  })
})

describe('article hero OG image', () => {
  it('returns the hero image cropped to 1200x630 without overlays', async () => {
    const hero = await pngBuffer('#4466aa')
    const fetchImage = vi.fn().mockResolvedValue({ buffer: hero })

    const response = await renderArticleOgImage('https://r2.example/hero.jpg', fetchImage)
    const { bytes, metadata } = await responseMeta(response)

    expect(fetchImage).toHaveBeenCalledWith('https://r2.example/hero.jpg')
    expect(response.headers.get('content-type')).toBe(OG_CONTENT_TYPE)
    expect(metadata.format).toBe('png')
    expect(metadata.width).toBe(OG_SIZE.width)
    expect(metadata.height).toBe(OG_SIZE.height)
    const { data, info } = await sharp(bytes).raw().toBuffer({ resolveWithObject: true })
    expect([data[0], data[1], data[2]]).toEqual([0x44, 0x66, 0xaa])
    expect(info.channels).toBeGreaterThanOrEqual(3)
  })

  it('falls back to the logo when there is no hero or the fetch fails', async () => {
    const logo = await responseMeta(await renderLogoOgImage())

    for (const args of [
      [undefined, vi.fn()],
      ['https://r2.example/missing.jpg', vi.fn().mockRejectedValue(new Error('offline'))],
    ] as const) {
      const response = await renderArticleOgImage(args[0], args[1])
      const { bytes } = await responseMeta(response)

      expect(bytes).toEqual(logo.bytes)
    }
  })
})

describe('opengraph-image routes', () => {
  const readRoute = async (relativePath: string) =>
    readFile(process.cwd() + '/' + relativePath, 'utf8')

  it('uses the logo card for home, category and region pages', async () => {
    for (const file of [
      'src/app/(frontend)/[locale]/opengraph-image.tsx',
      'src/app/(frontend)/[locale]/categories/[slug]/opengraph-image.tsx',
      'src/app/(frontend)/[locale]/regions/[slug]/opengraph-image.tsx',
    ]) {
      const route = await readRoute(file)

      expect(route, file).toContain('renderLogoOgImage()')
      expect(route, file).toContain(`export const alt = OG_ALT`)
      expect(route, file).not.toContain('renderOgImage')
    }
  })

  it('uses only the article hero for article pages', async () => {
    const route = await readRoute('src/app/(frontend)/[locale]/articles/[slug]/opengraph-image.tsx')

    expect(route).toContain('renderArticleOgImage')
    expect(route).toContain('mediaURL(article?.heroImage)')
    expect(route).not.toContain('renderOgImage')
    expect(route).not.toContain('category')
  })

  it('traces the logo SVG instead of the old card fonts', async () => {
    const config = await readRoute('next.config.ts')

    expect(config).toContain("'./public/logo-green.svg'")
    expect(config).not.toContain('src/fonts')
  })
})
