import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { act, createElement, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import type { Media } from '@/payload-types'
import { ArticleHero } from '@/features/articles/components/ArticleView/ArticleHero'
import { image as richTextImage } from '@/features/articles/components/RichText/helpers'
import { imageOptimizationSrc, mimeExtension, withMimeExtension } from '@/shared/lib/media'

const readProjectFile = (relativePath: string) =>
  readFile(path.join(process.cwd(), relativePath), 'utf8')

const extensionlessOriginal =
  'https://media.akarattv.com/media/61e63d90-83df-4d45-a5bf-aae93fa747b4/%D9%85%D8%B4%D8%B1%D9%88%D8%B9%20%D8%A7%D9%84%D8%B6%D8%AD%D9%89%20%D8%A8%D8%B7%D9%86%D8%AC%D8%A9'

const webpSize = (width: number) =>
  `https://media.akarattv.com/media/61e63d90-83df-4d45-a5bf-aae93fa747b4/%D9%85%D8%B4%D8%B1%D9%88%D8%B9%20%D8%A7%D9%84%D8%B6%D8%AD%D9%89%20%D8%A8%D8%B7%D9%86%D8%AC%D8%A9-${width}x${Math.round(width * 0.625)}.webp`

const mediaFixture = {
  id: 66,
  alt: 'مشروع الضحى بطنجة',
  url: extensionlessOriginal,
  mimeType: 'image/jpeg',
  width: 2000,
  height: 1250,
  sizes: {
    thumbnail: { url: webpSize(400) },
    small: { url: webpSize(800) },
    medium: { url: webpSize(1200) },
    large: { url: webpSize(1600) },
  },
} as Media

const optimizedURLParam = (src?: null | string): string | undefined => {
  if (!src) return undefined
  const url = new URL(src, 'https://www.akarattv.com')
  return url.searchParams.get('url') ?? undefined
}

const renderToContainer = async (node: ReactNode) => {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

  await act(async () => {
    root.render(node)
  })

  return { container, unmount: () => act(async () => root.unmount()) }
}

describe('mimeExtension', () => {
  it('maps every accepted upload mime type to its canonical extension', () => {
    expect(mimeExtension('image/jpeg')).toBe('jpg')
    expect(mimeExtension('image/png')).toBe('png')
    expect(mimeExtension('image/webp')).toBe('webp')
    expect(mimeExtension('image/avif')).toBe('avif')
    expect(mimeExtension('image/gif')).toBe('gif')
  })

  it('ignores parameters, casing, and unsupported mime types', () => {
    expect(mimeExtension('IMAGE/JPEG; charset=binary')).toBe('jpg')
    expect(mimeExtension('image/svg+xml')).toBe(undefined)
    expect(mimeExtension('')).toBe(undefined)
    expect(mimeExtension(null)).toBe(undefined)
  })
})

describe('withMimeExtension', () => {
  it('appends the mime-derived extension to extensionless Arabic or Latin filenames', () => {
    expect(withMimeExtension('مشروع الضحى بطنجة', 'image/jpeg')).toBe('مشروع الضحى بطنجة.jpg')
    expect(withMimeExtension('تهنئة الخلفيوي', 'image/jpeg')).toBe('تهنئة الخلفيوي.jpg')
    expect(withMimeExtension('photo', 'image/png')).toBe('photo.png')
  })

  it('leaves filenames that already have an extension untouched', () => {
    expect(withMimeExtension('photo.JPG', 'image/png')).toBe('photo.JPG')
    expect(withMimeExtension('صورة.webp', 'image/jpeg')).toBe('صورة.webp')
    expect(withMimeExtension('my.photo.png', 'image/png')).toBe('my.photo.png')
  })

  it('does not invent an extension for unknown mime types or empty filenames', () => {
    expect(withMimeExtension('photo', 'application/octet-stream')).toBe('photo')
    expect(withMimeExtension('photo', null)).toBe('photo')
    expect(withMimeExtension('   ', 'image/jpeg')).toBe('')
  })
})

describe('imageOptimizationSrc', () => {
  it('prefers the largest generated WebP derivative over an extensionless original', () => {
    expect(imageOptimizationSrc(mediaFixture)).toBe(webpSize(1600))
  })

  it('prefers WebP derivatives over non-WebP size URLs', () => {
    expect(
      imageOptimizationSrc({
        url: extensionlessOriginal,
        sizes: { medium: { url: '/medium.jpg' }, large: { url: '/large.webp' } },
      }),
    ).toBe('/large.webp')
  })

  it('falls back to other extensioned size URLs and then to the original URL', () => {
    expect(
      imageOptimizationSrc({ url: '/original.jpg', sizes: { medium: { url: '/medium.jpg' } } }),
    ).toBe('/medium.jpg')
    expect(imageOptimizationSrc({ url: '/original.jpg' })).toBe('/original.jpg')
    expect(imageOptimizationSrc({ url: extensionlessOriginal })).toBe(extensionlessOriginal)
  })

  it('handles missing media and empty size entries', () => {
    expect(imageOptimizationSrc(null)).toBe(undefined)
    expect(imageOptimizationSrc(undefined)).toBe(undefined)
    expect(imageOptimizationSrc({ sizes: { large: { url: null } } })).toBe(undefined)
  })
})

describe('Image components use the WebP-preferring source', () => {
  it('ArticleHero renders the WebP size URL rather than the extensionless original', async () => {
    const { container, unmount } = await renderToContainer(
      createElement(ArticleHero, { image: mediaFixture, title: 'مشروع الضحى بطنجة' }),
    )

    expect(optimizedURLParam(container.querySelector('img')?.getAttribute('src'))).toBe(
      webpSize(1600),
    )
    await unmount()
  })

  it('RichText image renders the WebP size URL rather than the extensionless original', async () => {
    const { container, unmount } = await renderToContainer(
      richTextImage(mediaFixture, 'Alt', undefined, 'ar'),
    )

    expect(optimizedURLParam(container.querySelector('img')?.getAttribute('src'))).toBe(
      webpSize(1600),
    )
    await unmount()
  })

  it('falls back to the original URL when a media document has no derivatives', async () => {
    const { container, unmount } = await renderToContainer(
      richTextImage({ ...mediaFixture, sizes: undefined }, 'Alt', undefined, 'ar'),
    )

    expect(optimizedURLParam(container.querySelector('img')?.getAttribute('src'))).toBe(
      extensionlessOriginal,
    )
    await unmount()
  })

  it('routes every article <Image> call site through imageOptimizationSrc', async () => {
    const callSites = [
      'src/features/articles/components/ArticleView/ArticleHero.tsx',
      'src/features/articles/components/ArticleView/ArticleMeta.tsx',
      'src/features/articles/components/ArticleView/ArticleRail.tsx',
      'src/features/articles/components/ArticleView/RelatedArticles.tsx',
      'src/features/articles/components/RichText/helpers.tsx',
      'src/shared/lib/content/shared.ts',
    ]

    for (const file of callSites) {
      const source = await readProjectFile(file)
      expect(source, `${file} must import imageOptimizationSrc`).toContain(
        "from '@/shared/lib/media'",
      )
      expect(source, `${file} must use imageOptimizationSrc`).toContain('imageOptimizationSrc(')
    }
  })
})
