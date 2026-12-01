import { describe, expect, it } from 'vitest'

import {
  MOST_READ_LIMIT,
  MOST_READ_MIN_ARTICLES,
  MOST_READ_MIN_VIEWS,
  rankArticleViews,
  selectMostRead,
} from '@/features/analytics/lib/mostRead'
import type { DailyAggregateRow } from '@/features/analytics/types'

const row = (overrides: Partial<DailyAggregateRow> = {}): DailyAggregateRow => ({
  day: '2026-11-30',
  entityType: 'article',
  entityId: '1',
  eventType: 'article_view',
  locale: 'fr',
  slot: '',
  views: 10,
  clicks: 0,
  uniqueVisitors: 3,
  source: 'consent',
  ...overrides,
})

describe('rankArticleViews', () => {
  it('sums article views across every day in the window', () => {
    const ranked = rankArticleViews([
      row({ day: '2026-11-29', entityId: '1', views: 30 }),
      row({ day: '2026-11-30', entityId: '1', views: 20 }),
      row({ entityId: '2', views: 60 }),
    ])

    expect(ranked).toEqual([
      { articleId: '2', views: 60 },
      { articleId: '1', views: 50 },
    ])
  })

  it('adds anonymous rows to the same article totals', () => {
    const ranked = rankArticleViews([
      row({ entityId: '1', views: 15, source: 'consent', uniqueVisitors: 6 }),
      row({ entityId: '1', views: 10, source: 'anonymous', uniqueVisitors: 0 }),
      row({ entityId: '2', views: 30 }),
    ])

    expect(ranked).toEqual([
      { articleId: '2', views: 30 },
      { articleId: '1', views: 25 },
    ])
  })

  it('ignores ads, ad events and other event types', () => {
    const ranked = rankArticleViews([
      row({ entityType: 'ad', entityId: '9', views: 999 }),
      row({ eventType: 'ad_click', entityId: '8', views: 0, clicks: 99 }),
      row({ entityId: '3', views: 40 }),
    ])

    expect(ranked).toEqual([{ articleId: '3', views: 40 }])
  })

  it('drops articles below the minimum views and sorts by views then id', () => {
    const ranked = rankArticleViews([
      row({ entityId: '10', views: MOST_READ_MIN_VIEWS - 1 }),
      row({ entityId: '9', views: MOST_READ_MIN_VIEWS }),
      row({ entityId: '2', views: 50 }),
      row({ entityId: '1', views: 50 }),
    ])

    expect(ranked).toEqual([
      { articleId: '1', views: 50 },
      { articleId: '2', views: 50 },
      { articleId: '9', views: 25 },
    ])
  })

  it('can cap the ranked list to a candidate window', () => {
    const rows = Array.from({ length: 12 }, (_, index) =>
      row({ entityId: String(index + 1), views: 100 - index }),
    )

    expect(rankArticleViews(rows, { limit: 3 })).toHaveLength(3)
  })
})

describe('selectMostRead', () => {
  const ranked = Array.from({ length: 6 }, (_, index) => ({
    articleId: String(index + 1),
    views: 100 - index * 10,
  }))

  it('returns the top articles when enough of them clear the threshold', () => {
    const selection = selectMostRead(
      ranked,
      ranked.map((entry) => entry.articleId),
    )

    expect(selection.qualifies).toBe(true)
    expect(selection.articleIds).toHaveLength(MOST_READ_LIMIT)
    expect(selection.articleIds).toEqual(['1', '2', '3', '4', '5'])
  })

  it('hides the widget when fewer than the minimum number of articles qualify', () => {
    const selection = selectMostRead(
      ranked.slice(0, MOST_READ_MIN_ARTICLES - 1),
      ranked.map((entry) => entry.articleId),
    )

    expect(selection).toEqual({ articleIds: [], qualifies: false })
  })

  it('only counts articles that still exist and are published', () => {
    const selection = selectMostRead(ranked, ['1', '2', '3', '4', '6'])

    expect(selection.qualifies).toBe(true)
    expect(selection.articleIds).toEqual(['1', '2', '3', '4', '6'])
  })

  it('does not count ineligible articles toward the minimum', () => {
    const selection = selectMostRead(ranked, ['1', '2', '3', '4', '999'])

    expect(selection).toEqual({ articleIds: [], qualifies: false })
  })
})
