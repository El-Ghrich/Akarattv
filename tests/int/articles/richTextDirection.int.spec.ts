import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

import { RichText } from '@/features/articles/components/RichText'
import { createConverters } from '@/features/articles/components/RichText/converters'
import type { Locale } from '@/i18n/routing'

vi.mock('@/features/ads/components/AdSlot', () => ({ AdSlot: () => null }))

const asConverter = (value: unknown) => value as (args: never) => unknown

const convertersFor = (locale: Locale) =>
  createConverters({
    defaultConverters: {
      text: ({ node }: { node: { text?: string } }) => node.text ?? '',
    } as never,
    headingIds: new WeakMap(),
    locale,
    placement: null,
  })

const render = (element: unknown): string => renderToStaticMarkup(element as never)
const renderRichText = (content: unknown, locale: Locale): string =>
  render(createElement(RichText, { content: content as never, locale }))

const blockArgs = { nodesToJSX: () => ['نص'] }

describe('article body direction', () => {
  it('uses the article locale for paragraphs, even when the stored node says ltr', () => {
    const paragraph = asConverter(convertersFor('ar').paragraph)
    const html = render(
      paragraph({
        ...blockArgs,
        node: { children: [], direction: 'ltr' },
      } as never),
    )

    expect(html).toContain('<p dir="rtl">')
  })

  it('uses the article locale for headings, quotes and lists', () => {
    const converters = convertersFor('ar')
    const heading = asConverter(converters.heading)
    const quote = asConverter(converters.quote)
    const list = asConverter(converters.list)
    const node = { children: [], direction: 'ltr' }

    expect(render(heading({ ...blockArgs, node: { ...node, tag: 'h2' } } as never))).toContain(
      '<h2 dir="rtl">',
    )
    expect(render(quote({ ...blockArgs, node } as never))).toContain('<blockquote dir="rtl">')
    expect(
      render(list({ ...blockArgs, node: { ...node, listType: 'bullet', tag: 'ul' } } as never)),
    ).toContain('<ul class="list-bullet" dir="rtl">')
  })

  it('keeps French article blocks ltr', () => {
    const paragraph = asConverter(convertersFor('fr').paragraph)
    const html = render(
      paragraph({
        ...blockArgs,
        node: { children: [], direction: 'rtl' },
      } as never),
    )

    expect(html).toContain('<p dir="ltr">')
  })

  it('uses the article locale for rich-text blocks', () => {
    const blocks = convertersFor('ar').blocks as Record<string, unknown>

    const pullQuote = render(
      asConverter(blocks.pullQuote)({ node: { fields: { quote: 'اقتباس' } } } as never),
    )
    const related = render(
      asConverter(blocks.relatedArticle)({ node: { fields: { article: 7 } } } as never),
    )
    const infoBox = render(
      asConverter(blocks.infoBox)({
        node: { fields: { body: 'نص', title: 'عنوان', variant: 'info' } },
      } as never),
    )
    const imageBlock = render(
      asConverter(blocks.imageBlock)({
        node: {
          fields: {
            alt: 'بديل',
            caption: 'تعليق',
            image: { height: 900, url: '/media/x.jpg', width: 1200 },
          },
        },
      } as never),
    )

    expect(pullQuote).toContain('<blockquote dir="rtl">')
    expect(related).toContain('<aside class="rich-text__related" dir="rtl">')
    expect(infoBox).toContain('dir="rtl"')
    expect(imageBlock).toContain('<figure class="rich-text__figure" dir="rtl">')
  })

  it('does not inject text-align:left on Arabic paragraphs with the default start format', () => {
    const content = {
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            format: 'start',
            direction: null,
            indent: 0,
            children: [{ type: 'text', text: 'نص عربي', format: 0, detail: 0, mode: 'normal' }],
          },
        ],
      },
    }

    const html = renderRichText(content, 'ar')

    expect(html).toContain('<p dir="rtl">')
    expect(html).not.toMatch(/text-align\s*:\s*left/i)
  })

  it('keeps explicit center alignment while staying rtl in Arabic', () => {
    const content = {
      root: {
        type: 'root',
        children: [
          {
            type: 'paragraph',
            format: 'center',
            direction: null,
            indent: 0,
            children: [{ type: 'text', text: 'نص عربي', format: 0, detail: 0, mode: 'normal' }],
          },
        ],
      },
    }

    const html = renderRichText(content, 'ar')

    expect(html).toContain('<p dir="rtl" style="text-align:center">')
  })
})
