import { defaultColors } from '@payloadcms/richtext-lexical'
import Image from 'next/image'
import type { CSSProperties, ReactNode } from 'react'

import type { Locale } from '@/i18n/routing'
import { imageOptimizationSrc } from '@/shared/lib/media'

import type { InfoBoxFields, MediaFields } from './types'

/**
 * The article locale owns the base direction of body blocks. Lexical's stored
 * node direction is unreliable (it is inherited when the editor presses Enter),
 * and `dir="auto"` is worse for an Arabic article because a leading number or
 * Latin token makes the browser compute `ltr` for a whole Arabic paragraph.
 * An explicit locale keeps Arabic copy right-aligned; within that base
 * direction the browser still orders mixed Latin runs correctly.
 */
export const dir = (_node: unknown, locale: Locale): 'ltr' | 'rtl' =>
  locale === 'ar' ? 'rtl' : 'ltr'

/**
 * Payload's default Lexical→JSX converter turns `format: 'start'` into
 * `style="text-align:left"`, which overrides `dir="rtl"` on Arabic copy.
 * `disableTextAlign` on <RichText> switches that off; this helper preserves
 * explicitly chosen alignment with logical values in Arabic.
 */
export const textAlignStyle = (node: unknown, locale: Locale): CSSProperties | undefined => {
  const format = (node as { format?: unknown }).format

  if (typeof format !== 'string') return undefined

  switch (format) {
    case 'center':
      return { textAlign: 'center' }
    case 'justify':
      return { textAlign: 'justify' }
    case 'end':
      return { textAlign: 'end' }
    case 'right':
      return locale === 'ar' ? { textAlign: 'end' } : { textAlign: 'right' }
    case 'left':
      return locale === 'ar' ? { textAlign: 'start' } : { textAlign: 'left' }
    default:
      // 'start' follows dir (right in Arabic, left in French).
      return undefined
  }
}

export const articleHref = (reference: unknown, locale: Locale): string => {
  if (reference !== null && typeof reference === 'object') {
    const doc = reference as { id?: number | string; slug?: string | null }

    if (doc.slug) return `/${locale}/articles/${encodeURIComponent(doc.slug)}`
    if (doc.id !== undefined) return `/${locale}/articles/${doc.id}`
  }

  if (typeof reference === 'number' || typeof reference === 'string') {
    return `/${locale}/articles/${encodeURIComponent(String(reference))}`
  }

  return '#'
}

export const asMedia = (value: unknown): MediaFields | null =>
  value !== null && typeof value === 'object' ? (value as MediaFields) : null

/**
 * Body images sit inside the 720px article column, so that is the widest they
 * are ever painted at 1x. `next/image` turns this into a `srcset` of real
 * widths (400/800/1200/1600) and lets the browser pick one.
 */
const BODY_IMAGE_SIZES = '(max-width: 800px) 100vw, 720px'

export const image = (
  media: MediaFields,
  alt: string,
  caption: null | string | undefined,
  locale: Locale,
): ReactNode => {
  const src = imageOptimizationSrc(media)
  if (!src) return null

  return (
    <figure className="rich-text__figure" dir={dir({}, locale)}>
      <Image
        alt={alt}
        // Stored dimensions reserve the right amount of space before load.
        // Fall back to a 4:3 box for documents predating the media pipeline.
        height={media.height ?? 900}
        sizes={BODY_IMAGE_SIZES}
        src={src}
        width={media.width ?? 1200}
      />
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  )
}

const YOUTUBE_ID =
  /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/i

export const youtubeId = (url?: null | string): string | null => {
  if (!url) return null

  return YOUTUBE_ID.exec(url)?.[1] ?? null
}

export const infoBoxLabel: Record<NonNullable<InfoBoxFields['variant']>, Record<Locale, string>> = {
  info: { ar: 'معلومة', fr: 'Information' },
  tip: { ar: 'نصيحة', fr: 'Conseil' },
  warning: { ar: 'تحذير', fr: 'Avertissement' },
}

export const relatedLabel: Record<Locale, string> = {
  ar: 'مقال ذو صلة',
  fr: 'Article lié',
}

export const textColor = (node: { color?: unknown }): string | undefined => {
  if (typeof node.color !== 'string') return undefined

  const palette = defaultColors.text as Record<string, { css?: { color?: string } } | undefined>

  return palette[node.color]?.css?.color
}
