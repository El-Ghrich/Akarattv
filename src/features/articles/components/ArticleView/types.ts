import type { Article, Category, Media } from '@/payload-types'
import type { Locale } from '@/i18n/routing'
import type { MostReadItem } from '@/features/analytics/lib/mostRead'

export type ArticleTeaser = {
  category?: Category | number | null
  createdAt?: string
  excerpt?: null | string
  heroImage?: Media | number | null
  id: number
  publishedAt?: null | string
  slug?: null | string
  title: string
}

export type ArticleViewProps = {
  article: Article
  latest?: ArticleTeaser[]
  locale: Locale
  /** Public "Most read" list. Empty until the analytics thresholds are met. */
  mostRead?: MostReadItem[]
  preview?: boolean
  /** Render reserved ad shells. Live Preview opts out. */
  showAdSlots?: boolean
  shareUrl: string
}
