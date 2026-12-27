import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ArticleHero } from '@/features/articles/components/ArticleView/ArticleHero'

const image = (caption?: string) =>
  ({
    alt: 'صورة المقال',
    caption: caption ?? null,
    height: 900,
    id: 1,
    url: '/media/hero.jpg',
    width: 1600,
  }) as never

const renderCaption = (caption?: string) =>
  renderToStaticMarkup(
    React.createElement(ArticleHero, {
      image: image(caption),
      title: 'عنوان المقال',
    }),
  )

describe('ArticleHero caption', () => {
  it('centers the caption without the white bar and subdues its text', () => {
    const html = renderCaption('صورة توضيحية للمشروع')

    expect(html).toContain('<figcaption class="')
    expect(html).toContain('صورة توضيحية للمشروع')

    const figcaption = html.match(/<figcaption class="([^"]+)"/)?.[1] ?? ''

    expect(figcaption).toContain('text-center')
    expect(figcaption).toContain('text-white/50')
    expect(figcaption).toContain('font-normal')
    expect(figcaption).toContain('text-xs')
    expect(figcaption).not.toContain('bg-surface')
    expect(figcaption).not.toContain('border-t')
    expect(figcaption).not.toContain('sm:flex-row')
    expect(html).not.toContain('font-semibold text-ink-700')
  })

  it('renders no caption element when the media has no caption', () => {
    expect(renderCaption()).not.toContain('<figcaption')
  })
})
