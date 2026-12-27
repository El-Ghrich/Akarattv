import { hasLocale } from 'next-intl'

import { renderArticleOgImage } from '@/features/seo/components/ogImage/serve'
import { OG_ALT, OG_CONTENT_TYPE, OG_SIZE } from '@/features/seo/components/ogImage/theme'
import { getArticle } from '@/features/articles/lib/articles'
import { mediaURL } from '@/features/seo/lib/seo'
import { routing } from '@/i18n/routing'
import { decodeSlug } from '@/shared/lib/urls'

export const alt = OG_ALT
export const size = OG_SIZE
export const contentType = OG_CONTENT_TYPE
export const revalidate = 3600

type ImageProps = {
  params: Promise<{ locale: string; slug: string }>
}

export default async function Image({ params }: ImageProps) {
  const { locale, slug } = await params
  const typedLocale = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale
  const article = await getArticle(decodeSlug(slug), typedLocale, false)

  return renderArticleOgImage(mediaURL(article?.heroImage))
}
