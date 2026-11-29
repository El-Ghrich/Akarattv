import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { ArticleView } from '@/features/articles/components/ArticleView'

const article = {
  _status: 'draft',
  content: null,
  excerpt: 'ملخص المقال',
  id: 1,
  relatedArticles: [],
  title: 'عنوان المقال',
  updatedAt: null,
} as never

const render = (locale: 'ar' | 'fr') =>
  renderToStaticMarkup(
    React.createElement(ArticleView, {
      article,
      locale,
      preview: true,
      shareUrl: 'https://example.com/articles/1',
    }),
  )

describe('ArticleView direction', () => {
  it('renders Arabic articles inside an RTL wrapper', () => {
    const html = render('ar')

    expect(html).toContain('<div dir="rtl" lang="ar">')
  })

  it('never lets browser auto-detection override the article locale', () => {
    for (const locale of ['ar', 'fr'] as const) {
      expect(render(locale)).not.toContain('dir="auto"')
    }
  })

  it('keeps French articles LTR', () => {
    expect(render('fr')).toContain('<div dir="ltr" lang="fr">')
  })
})
