import type { AnalyticsDailyAggregate } from '../types'

/** Public "Most read" window and the minimum data needed to show it. */
export const MOST_READ_WINDOW_DAYS = 7
export const MOST_READ_MIN_ARTICLES = 5
export const MOST_READ_MIN_VIEWS = 25
export const MOST_READ_LIMIT = 5

export type ArticleViewTotal = {
  articleId: string
  views: number
}

/** Trimmed article shape the public widget renders. */
export type MostReadItem = {
  id: number
  publishedAt: string | null
  slug: string | null
  title: string
  views: number
}

export type MostReadSelection = {
  articleIds: string[]
  qualifies: boolean
}

/**
 * Sums article views over rolled-up rows and returns only the articles that
 * clear `minViews`. Ties fall back to the numeric id so the order is stable
 * between requests and does not depend on database row order.
 */
export function rankArticleViews(
  rows: readonly AnalyticsDailyAggregate[],
  options: { limit?: number; minViews?: number } = {},
): ArticleViewTotal[] {
  const minViews = options.minViews ?? MOST_READ_MIN_VIEWS
  const limit = options.limit ?? Number.POSITIVE_INFINITY
  const totals = new Map<string, number>()

  for (const row of rows) {
    if (row.entityType !== 'article' || row.eventType !== 'article_view') continue

    totals.set(row.entityId, (totals.get(row.entityId) ?? 0) + row.views)
  }

  return [...totals.entries()]
    .map(([articleId, views]) => ({ articleId, views }))
    .filter((entry) => entry.views >= minViews)
    .sort(
      (left, right) =>
        right.views - left.views ||
        left.articleId.localeCompare(right.articleId, undefined, { numeric: true }),
    )
    .slice(0, limit)
}

/**
 * Applies the public thresholds to an already-ranked list. The widget stays
 * hidden unless at least {@link MOST_READ_MIN_ARTICLES} still-published
 * articles qualify, which avoids a nearly empty "most read" block on launch.
 */
export function selectMostRead(
  ranked: readonly ArticleViewTotal[],
  eligibleArticleIds: readonly (string | number)[],
  options: { limit?: number; minArticles?: number } = {},
): MostReadSelection {
  const limit = options.limit ?? MOST_READ_LIMIT
  const minArticles = options.minArticles ?? MOST_READ_MIN_ARTICLES
  const eligible = new Set(eligibleArticleIds.map(String))
  const qualifying = ranked.filter((entry) => eligible.has(entry.articleId))

  if (qualifying.length < minArticles) return { articleIds: [], qualifies: false }

  return {
    articleIds: qualifying.slice(0, limit).map((entry) => entry.articleId),
    qualifies: true,
  }
}
