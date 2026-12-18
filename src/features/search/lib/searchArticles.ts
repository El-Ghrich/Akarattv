import { getPayload } from 'payload'

import config from '@/payload.config'
import type { Article } from '@/payload-types'
import type { Locale } from '@/i18n/routing'

export type SearchArticleResult = {
  id: number
  title: string
  slug: string
  excerpt: string
  publishedAt?: string | null
  category?: string
  imageUrl?: string | null
}

type SearchArticlesArgs = {
  locale: Locale
  q: string
  limit: number
}

const asText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined)

const categoryName = (value: Article['category']): string | undefined => {
  if (!value || typeof value !== 'object') return undefined
  const name = (value as { name?: unknown }).name
  return asText(name)
}

const imageUrl = (value: Article['heroImage']): string | null | undefined => {
  if (!value || typeof value !== 'object') return undefined
  const url = (value as { url?: unknown }).url
  return typeof url === 'string' ? url : undefined
}

export async function searchArticles({
  locale,
  q,
  limit,
}: SearchArticlesArgs): Promise<SearchArticleResult[]> {
  const payload = await getPayload({ config })

  const result = await payload.find({
    collection: 'articles',
    depth: 1,
    fallbackLocale: false,
    limit,
    locale,
    overrideAccess: false,
    sort: '-publishedAt',
    where: {
      and: [
        { _status: { equals: 'published' } },
        {
          or: [{ title: { contains: q } }, { excerpt: { contains: q } }],
        },
      ],
    },
  })

  return (result.docs as Article[]).map((doc) => ({
    id: doc.id,
    slug: doc.slug,
    title: doc.title,
    excerpt: doc.excerpt,
    publishedAt: doc.publishedAt,
    category: categoryName(doc.category),
    imageUrl: imageUrl(doc.heroImage) ?? null,
  }))
}
