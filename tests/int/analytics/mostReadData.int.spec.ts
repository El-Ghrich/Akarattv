import type { Payload } from 'payload'
import { describe, expect, it, vi } from 'vitest'

import {
  loadMostReadArticles,
  loadWeeklyTopArticles,
  type MostReadItem,
} from '@/features/analytics/server/mostRead'
import type { DailyAggregateRow } from '@/features/analytics/types'

const now = new Date('2026-11-30T10:00:00.000Z')

const row = (overrides: Partial<DailyAggregateRow> = {}): DailyAggregateRow => ({
  day: '2026-11-30',
  entityType: 'article',
  entityId: '1',
  eventType: 'article_view',
  locale: 'fr',
  slot: '',
  views: 30,
  clicks: 0,
  uniqueVisitors: 5,
  source: 'consent',
  ...overrides,
})

const manyRows = (views: number[]): DailyAggregateRow[] =>
  views.map((value, index) => row({ entityId: String(index + 1), views: value }))

const articleDoc = (id: number, title = `Article ${id}`) => ({
  id,
  title,
  slug: `article-${id}`,
  publishedAt: '2026-11-20T10:00:00.000Z',
})

const fakePayload = (docs: Array<ReturnType<typeof articleDoc>>) => {
  const find = vi.fn().mockResolvedValue({ docs })

  return { find, payload: { find } as unknown as Payload }
}

const fakeStore = (rows: DailyAggregateRow[] | Error) => ({
  readDailyAggregates: vi.fn(async () => {
    if (rows instanceof Error) throw rows
    return rows
  }),
})

describe('loadMostReadArticles', () => {
  it('reads the last seven Casablanca days for the requested locale', async () => {
    const store = fakeStore(manyRows([100, 80, 60, 40, 30]))
    const { payload } = fakePayload([1, 2, 3, 4, 5].map((id) => articleDoc(id)))

    await loadMostReadArticles('fr', payload, { now, store })

    expect(store.readDailyAggregates).toHaveBeenCalledWith({
      startDay: '2026-11-24',
      endDay: '2026-11-30',
      entityType: 'article',
      locale: 'fr',
    })
  })

  it('returns the qualifying published articles ordered by views', async () => {
    const store = fakeStore(manyRows([100, 80, 60, 40, 30]))
    const { payload, find } = fakePayload([1, 2, 3, 4, 5].map((id) => articleDoc(id)))

    const items = await loadMostReadArticles('fr', payload, { now, store })

    expect(items.map((item) => [item.id, item.views])).toEqual([
      [1, 100],
      [2, 80],
      [3, 60],
      [4, 40],
      [5, 30],
    ])
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        collection: 'articles',
        locale: 'fr',
        overrideAccess: false,
        where: expect.objectContaining({
          and: expect.arrayContaining([
            expect.objectContaining({ _status: { equals: 'published' } }),
          ]),
        }),
      }),
    )
  })

  it('ranks articles by combined consented and anonymous views', async () => {
    const store = fakeStore([
      row({ entityId: '1', views: 20, source: 'consent' }),
      row({ entityId: '1', views: 10, source: 'anonymous', uniqueVisitors: 0 }),
      ...manyRows([80, 60, 40, 30]).map((entry, index) =>
        row({ entityId: String(index + 2), views: [80, 60, 40, 30][index] }),
      ),
    ])
    const { payload } = fakePayload([1, 2, 3, 4, 5].map((id) => articleDoc(id)))

    const items = await loadMostReadArticles('fr', payload, { now, store })

    expect(items.map((item) => [item.id, item.views])).toEqual([
      [2, 80],
      [3, 60],
      [4, 40],
      [1, 30],
      [5, 30],
    ])
  })

  it('caps the widget at the top five articles', async () => {
    const store = fakeStore(manyRows([100, 90, 80, 70, 60, 50]))
    const { payload } = fakePayload([1, 2, 3, 4, 5, 6].map((id) => articleDoc(id)))

    const items = await loadMostReadArticles('fr', payload, { now, store })

    expect(items.map((item) => item.id)).toEqual([1, 2, 3, 4, 5])
  })

  it('hides the widget when fewer than five articles clear the threshold', async () => {
    const store = fakeStore(manyRows([100, 80, 60, 40, 24]))
    const { payload, find } = fakePayload([1, 2, 3, 4, 5].map((id) => articleDoc(id)))

    await expect(loadMostReadArticles('fr', payload, { now, store })).resolves.toEqual([])
    expect(find).not.toHaveBeenCalled()
  })

  it('does not count unpublished or deleted documents toward the minimum', async () => {
    const store = fakeStore(manyRows([100, 80, 60, 40, 30]))
    const { payload } = fakePayload([1, 2, 3, 4].map((id) => articleDoc(id)))

    await expect(loadMostReadArticles('fr', payload, { now, store })).resolves.toEqual([])
  })

  it('hides the widget instead of failing when analytics is unavailable', async () => {
    const store = fakeStore(new Error('analytics is down'))
    const { payload, find } = fakePayload([])

    await expect(loadMostReadArticles('fr', payload, { now, store })).resolves.toEqual([])
    expect(find).not.toHaveBeenCalled()
  })

  it('returns the fields the public widget renders', async () => {
    const store = fakeStore(manyRows([100, 80, 60, 40, 30]))
    const { payload } = fakePayload([1, 2, 3, 4, 5].map((id) => articleDoc(id, `Title ${id}`)))

    const [first] = await loadMostReadArticles('fr', payload, { now, store })

    expect(first satisfies MostReadItem | undefined).toEqual({
      id: 1,
      title: 'Title 1',
      slug: 'article-1',
      publishedAt: '2026-11-20T10:00:00.000Z',
      views: 100,
    })
  })
})

describe('loadWeeklyTopArticles', () => {
  it('shows the top articles even below the public widget threshold', async () => {
    const store = fakeStore(manyRows([20, 10, 5]))
    const { payload } = fakePayload([1, 2, 3].map((id) => articleDoc(id)))

    const items = await loadWeeklyTopArticles(payload, 'ar', { now, store, limit: 5 })

    expect(items.map((item) => [item.id, item.views])).toEqual([
      [1, 20],
      [2, 10],
      [3, 5],
    ])
  })

  it('includes anonymous rows in the dashboard ranking', async () => {
    const store = fakeStore([
      row({ entityId: '1', views: 12, source: 'consent' }),
      row({ entityId: '1', views: 8, source: 'anonymous', uniqueVisitors: 0 }),
      row({ entityId: '2', views: 15 }),
    ])
    const { payload } = fakePayload([1, 2].map((id) => articleDoc(id)))

    const items = await loadWeeklyTopArticles(payload, 'fr', { now, store, limit: 5 })

    expect(items.map((item) => [item.id, item.views])).toEqual([
      [1, 20],
      [2, 15],
    ])
  })

  it('reads every locale so the admin panel reflects the whole site', async () => {
    const store = fakeStore([])
    const { payload } = fakePayload([])

    await loadWeeklyTopArticles(payload, 'fr', { now, store })

    expect(store.readDailyAggregates).toHaveBeenCalledWith({
      startDay: '2026-11-24',
      endDay: '2026-11-30',
      entityType: 'article',
    })
  })

  it('returns an empty list when analytics is unavailable', async () => {
    const store = fakeStore(new Error('analytics is down'))
    const { payload } = fakePayload([])

    await expect(
      loadWeeklyTopArticles(payload, 'fr', { now, store }),
    ).resolves.toEqual([])
  })
})
