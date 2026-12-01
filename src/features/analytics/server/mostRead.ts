import { unstable_cache } from 'next/cache'
import { getPayload, type Payload } from 'payload'

import config from '@/payload.config'
import type { Locale } from '@/i18n/routing'
import type { AnalyticsStore } from '../types'

import { CONTENT_TAGS } from '@/shared/lib/cacheTags'
import {
  MOST_READ_LIMIT,
  MOST_READ_MIN_ARTICLES,
  MOST_READ_WINDOW_DAYS,
  rankArticleViews,
  selectMostRead,
  type MostReadItem,
} from '../lib/mostRead'

export type { MostReadItem } from '../lib/mostRead'
import { analyticsStore } from './store'
import { addCasablancaDays, casablancaDayKey } from './timezone'

/** Rebuild the public widget every five minutes without a deploy. */
export const MOST_READ_REVALIDATE_SECONDS = 300

/** Bound the join so a busy week cannot produce an unbounded `id IN (...)`. */
const CANDIDATE_LIMIT = 50

type ArticleReadStore = Pick<AnalyticsStore, 'readDailyAggregates'>

type ArticleDoc = {
  id: number | string
  publishedAt?: string | null
  slug?: string | null
  title?: string | null
}

export type WeeklyTopArticle = {
  id: number
  slug: string | null
  title: string
  views: number
}

type LoadOptions = {
  now?: Date
  store?: ArticleReadStore
}

function windowStart(now: Date): { startDay: string; endDay: string } {
  const endDay = casablancaDayKey(now)

  return { startDay: addCasablancaDays(endDay, -(MOST_READ_WINDOW_DAYS - 1)), endDay }
}

function numericIds(articleIds: readonly string[]): number[] {
  return articleIds
    .map((articleId) => Number(articleId))
    .filter((articleId) => Number.isFinite(articleId))
}

function toDoc(doc: unknown): ArticleDoc | null {
  if (!doc || typeof doc !== 'object') return null

  const record = doc as Record<string, unknown>
  const id = record.id

  if (typeof id !== 'number' && typeof id !== 'string') return null

  return {
    id,
    publishedAt: typeof record.publishedAt === 'string' ? record.publishedAt : null,
    slug: typeof record.slug === 'string' ? record.slug : null,
    title: typeof record.title === 'string' ? record.title : null,
  }
}

async function readRows(
  store: ArticleReadStore,
  now: Date,
  locale?: Locale,
): Promise<Awaited<ReturnType<ArticleReadStore['readDailyAggregates']>> | null> {
  const { startDay, endDay } = windowStart(now)

  try {
    return await store.readDailyAggregates({
      startDay,
      endDay,
      entityType: 'article',
      ...(locale ? { locale } : {}),
    })
  } catch (error) {
    // The public site must keep rendering when the analytics database is
    // unavailable; the widget simply hides.
    console.error('[analytics/most-read] aggregate read failed', error)
    return null
  }
}

/**
 * Public "Most read" data for one locale. Hidden until at least five published
 * articles have cleared the minimum view count, so a fresh site never shows an
 * almost-empty popularity block. Any analytics failure hides it as well.
 */
export async function loadMostReadArticles(
  locale: Locale,
  payload: Payload,
  options: LoadOptions = {},
): Promise<MostReadItem[]> {
  const store = options.store ?? analyticsStore
  const rows = await readRows(store, options.now ?? new Date(), locale)

  if (!rows) return []

  const ranked = rankArticleViews(rows, { limit: CANDIDATE_LIMIT })

  // No point querying documents when the aggregate side cannot meet the
  // display threshold on its own.
  if (ranked.length < MOST_READ_MIN_ARTICLES) return []

  const ids = numericIds(ranked.map((entry) => entry.articleId))

  if (ids.length === 0) return []

  const result = await payload.find({
    collection: 'articles',
    depth: 0,
    fallbackLocale: false,
    limit: ids.length,
    locale,
    overrideAccess: false,
    pagination: false,
    select: { id: true, publishedAt: true, slug: true, title: true },
    where: {
      and: [{ id: { in: ids } }, { _status: { equals: 'published' } }],
    },
  })

  const docs = result.docs
    .map(toDoc)
    .filter((doc): doc is ArticleDoc => doc !== null)
  const selection = selectMostRead(
    ranked,
    docs.map((doc) => doc.id),
    { minArticles: MOST_READ_MIN_ARTICLES },
  )

  if (!selection.qualifies) return []

  const byId = new Map(docs.map((doc) => [String(doc.id), doc]))
  const viewsById = new Map(ranked.map((entry) => [entry.articleId, entry.views]))

  return selection.articleIds.flatMap((articleId) => {
    const doc = byId.get(articleId)
    if (!doc) return []

    return [
      {
        id: Number(doc.id),
        publishedAt: doc.publishedAt ?? null,
        slug: doc.slug ?? null,
        title: doc.title ?? `Article #${articleId}`,
        views: viewsById.get(articleId) ?? 0,
      },
    ]
  })
}

/**
 * Admin panel variant: the top articles this week across every locale, without
 * the public display threshold. A failure returns an empty panel rather than
 * breaking the dashboard.
 */
export async function loadWeeklyTopArticles(
  payload: Payload,
  locale: Locale,
  options: LoadOptions & { limit?: number } = {},
): Promise<WeeklyTopArticle[]> {
  const store = options.store ?? analyticsStore
  const rows = await readRows(store, options.now ?? new Date())

  if (!rows) return []

  const ranked = rankArticleViews(rows, { limit: CANDIDATE_LIMIT, minViews: 1 })
  const ids = numericIds(ranked.map((entry) => entry.articleId))

  if (ids.length === 0) return []

  const result = await payload.find({
    collection: 'articles',
    depth: 0,
    fallbackLocale: false,
    limit: ids.length,
    locale,
    overrideAccess: true,
    pagination: false,
    select: { id: true, slug: true, title: true },
    where: { id: { in: ids } },
  })

  const byId = new Map(
    result.docs
      .map(toDoc)
      .filter((doc): doc is ArticleDoc => doc !== null)
      .map((doc) => [String(doc.id), doc]),
  )
  const limit = options.limit ?? MOST_READ_LIMIT

  return ranked.flatMap((entry) => {
    const doc = byId.get(entry.articleId)
    if (!doc || !Number.isFinite(Number(doc.id))) return []

    return [
      {
        id: Number(doc.id),
        slug: doc.slug ?? null,
        title: doc.title ?? `Article #${entry.articleId}`,
        views: entry.views,
      },
    ]
  }).slice(0, limit)
}

const cachedMostRead = unstable_cache(
  async (locale: Locale): Promise<MostReadItem[]> => {
    const payload = await getPayload({ config })

    return loadMostReadArticles(locale, payload)
  },
  ['most-read-articles'],
  {
    revalidate: MOST_READ_REVALIDATE_SECONDS,
    // Publishing or editing an article refreshes the widget immediately; the
    // five-minute revalidate still picks up view-count changes on its own.
    tags: [CONTENT_TAGS.articles],
  },
)

export const getMostReadArticles = (locale: Locale): Promise<MostReadItem[]> =>
  cachedMostRead(locale)
