import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  aggregateEventsForDay,
  rollupDay,
  runAnalyticsRollup,
} from '@/features/analytics/server/rollup'
import type {
  AnalyticsEventFact,
  AnalyticsStore,
} from '@/features/analytics/types'

const fact = (overrides: Partial<AnalyticsEventFact> = {}): AnalyticsEventFact => ({
  eventType: 'article_view',
  entityType: 'article',
  entityId: 'article-1',
  locale: 'fr',
  slot: null,
  visitorHash: 'a'.repeat(32),
  ...overrides,
})

const fakeStore = (overrides: Partial<AnalyticsStore> = {}): AnalyticsStore => ({
  writeEvents: vi.fn(),
  consumeRateLimit: vi.fn(),
  claimClick: vi.fn(),
  readEventsForDay: vi.fn().mockResolvedValue([]),
  readDailyAggregates: vi.fn().mockResolvedValue([]),
  writeDailyAggregates: vi.fn().mockResolvedValue(0),
  writeAnonymousEvents: vi.fn().mockResolvedValue(0),
  readAnonymousEventsForDay: vi.fn().mockResolvedValue([]),
  writeAnonymousDailyAggregates: vi.fn().mockResolvedValue(0),
  markRollupDay: vi.fn().mockResolvedValue(undefined),
  pruneEventsBeforeDay: vi.fn().mockResolvedValue(0),
  pruneAnonymousEventsBeforeDay: vi.fn().mockResolvedValue(0),
  ...overrides,
}) as AnalyticsStore

beforeEach(() => {
  vi.clearAllMocks()
})

describe('aggregateEventsForDay', () => {
  it('groups by every reporting dimension and counts distinct visitors', () => {
    const events = [
      fact({ visitorHash: 'a'.repeat(32) }),
      fact({ visitorHash: 'a'.repeat(32) }),
      fact({ visitorHash: 'b'.repeat(32) }),
    ]

    expect(aggregateEventsForDay('2026-01-15', events)).toEqual([
      {
        day: '2026-01-15',
        entityType: 'article',
        entityId: 'article-1',
        eventType: 'article_view',
        locale: 'fr',
        slot: '',
        views: 3,
        clicks: 0,
        uniqueVisitors: 2,
      },
    ])
  })

  it('creates click-only rows and keeps views and clicks separate', () => {
    const events = [
      fact({
        eventType: 'ad_view',
        entityType: 'ad',
        entityId: 'ad-1',
        slot: 'top-banner',
        visitorHash: 'a'.repeat(32),
      }),
      fact({
        eventType: 'ad_view',
        entityType: 'ad',
        entityId: 'ad-1',
        slot: 'top-banner',
        visitorHash: 'a'.repeat(32),
      }),
      fact({
        eventType: 'ad_view',
        entityType: 'ad',
        entityId: 'ad-1',
        slot: 'top-banner',
        visitorHash: 'b'.repeat(32),
      }),
      fact({
        eventType: 'ad_click',
        entityType: 'ad',
        entityId: 'ad-1',
        slot: 'top-banner',
        visitorHash: 'a'.repeat(32),
      }),
      fact({
        eventType: 'ad_click',
        entityType: 'ad',
        entityId: 'ad-1',
        slot: 'top-banner',
        visitorHash: 'c'.repeat(32),
      }),
      fact({
        eventType: 'ad_click',
        entityType: 'ad',
        entityId: 'ad-1',
        slot: 'top-banner',
        visitorHash: 'c'.repeat(32),
      }),
    ]

    expect(aggregateEventsForDay('2026-01-15', events)).toEqual([
      {
        day: '2026-01-15',
        entityType: 'ad',
        entityId: 'ad-1',
        eventType: 'ad_click',
        locale: 'fr',
        slot: 'top-banner',
        views: 0,
        clicks: 3,
        uniqueVisitors: 2,
      },
      {
        day: '2026-01-15',
        entityType: 'ad',
        entityId: 'ad-1',
        eventType: 'ad_view',
        locale: 'fr',
        slot: 'top-banner',
        views: 3,
        clicks: 0,
        uniqueVisitors: 2,
      },
    ])
  })

  it('normalizes a null slot to an empty string and keeps slots separate', () => {
    const events = [
      fact({
        eventType: 'ad_view',
        entityType: 'ad',
        entityId: 'ad-1',
        locale: 'ar',
        slot: null,
      }),
      fact({
        eventType: 'ad_view',
        entityType: 'ad',
        entityId: 'ad-1',
        locale: 'ar',
        slot: 'top-banner',
      }),
    ]

    expect(aggregateEventsForDay('2026-01-15', events)).toEqual([
      {
        day: '2026-01-15',
        entityType: 'ad',
        entityId: 'ad-1',
        eventType: 'ad_view',
        locale: 'ar',
        slot: '',
        views: 1,
        clicks: 0,
        uniqueVisitors: 1,
      },
      {
        day: '2026-01-15',
        entityType: 'ad',
        entityId: 'ad-1',
        eventType: 'ad_view',
        locale: 'ar',
        slot: 'top-banner',
        views: 1,
        clicks: 0,
        uniqueVisitors: 1,
      },
    ])
  })

  it('keeps locales and entities in separate groups', () => {
    const events = [
      fact({ entityId: 'article-1', locale: 'ar' }),
      fact({ entityId: 'article-1', locale: 'fr' }),
      fact({ entityId: 'article-2', locale: 'fr' }),
    ]

    expect(
      aggregateEventsForDay('2026-01-15', events).map((row) => [
        row.entityId,
        row.locale,
      ]),
    ).toEqual([
      ['article-1', 'ar'],
      ['article-1', 'fr'],
      ['article-2', 'fr'],
    ])
  })

  it('is deterministic regardless of input order', () => {
    const events = [
      fact({ eventType: 'ad_view', entityType: 'ad', entityId: 'ad-2' }),
      fact({ eventType: 'article_view', entityId: 'article-2' }),
      fact({ eventType: 'ad_view', entityType: 'ad', entityId: 'ad-1' }),
      fact({ eventType: 'article_view', entityId: 'article-1' }),
    ]
    const reversed = [...events].reverse()

    expect(aggregateEventsForDay('2026-01-15', events)).toEqual(
      aggregateEventsForDay('2026-01-15', reversed),
    )
  })

  it('returns no rows for an empty day', () => {
    expect(aggregateEventsForDay('2026-01-15', [])).toEqual([])
  })
})

describe('rollupDay', () => {
  it('reads the Casablanca day window, writes rows, then marks the day', async () => {
    const store = fakeStore()
    const events = [
      fact(),
      fact({ visitorHash: 'b'.repeat(32) }),
      fact({
        eventType: 'ad_click',
        entityType: 'ad',
        entityId: 'ad-1',
        slot: 'top-banner',
        visitorHash: 'c'.repeat(32),
      }),
    ]
    vi.mocked(store.readEventsForDay).mockResolvedValue(events)

    await expect(rollupDay(store, '2026-01-15')).resolves.toEqual({
      day: '2026-01-15',
      events: 3,
      rows: 2,
      anonymousEvents: 0,
      anonymousRows: 0,
    })

    expect(store.readEventsForDay).toHaveBeenCalledWith({
      startUtc: new Date('2026-01-14T23:00:00.000Z'),
      endUtc: new Date('2026-01-15T23:00:00.000Z'),
    })
    expect(store.writeDailyAggregates).toHaveBeenCalledWith(
      aggregateEventsForDay('2026-01-15', events),
    )
    expect(store.markRollupDay).toHaveBeenCalledWith('2026-01-15')

    const writeOrder =
      vi.mocked(store.writeDailyAggregates).mock.invocationCallOrder[0] ?? 0
    const markOrder = vi.mocked(store.markRollupDay).mock.invocationCallOrder[0] ?? 0

    expect(writeOrder).toBeGreaterThan(0)
    expect(markOrder).toBeGreaterThan(0)
    expect(writeOrder).toBeLessThan(markOrder)
  })

  it('recomputes the same rows when run twice for the same day', async () => {
    const store = fakeStore()
    vi.mocked(store.readEventsForDay).mockResolvedValue([fact()])

    await rollupDay(store, '2026-01-15')
    await rollupDay(store, '2026-01-15')

    const writes = vi.mocked(store.writeDailyAggregates).mock.calls

    expect(writes).toHaveLength(2)
    expect(writes[0]).toEqual(writes[1])
    expect(store.markRollupDay).toHaveBeenCalledTimes(2)
  })

  it('marks an empty day so prune knows it was processed', async () => {
    const store = fakeStore()

    await expect(rollupDay(store, '2026-01-15')).resolves.toEqual({
      day: '2026-01-15',
      events: 0,
      rows: 0,
      anonymousEvents: 0,
      anonymousRows: 0,
    })

    expect(store.writeDailyAggregates).toHaveBeenCalledWith([])
    expect(store.markRollupDay).toHaveBeenCalledWith('2026-01-15')
  })
})

describe('runAnalyticsRollup', () => {
  it('rolls up yesterday and today in Casablanca local time', async () => {
    const store = fakeStore()

    const result = await runAnalyticsRollup({
      store,
      now: new Date('2026-01-16T10:30:00.000Z'),
    })

    expect(store.markRollupDay).toHaveBeenNthCalledWith(1, '2026-01-15')
    expect(store.markRollupDay).toHaveBeenNthCalledWith(2, '2026-01-16')
    expect(result.days.map((day) => day.day)).toEqual(['2026-01-15', '2026-01-16'])
  })

  it('uses the local day near UTC midnight instead of the UTC day', async () => {
    const store = fakeStore()

    const result = await runAnalyticsRollup({
      store,
      now: new Date('2026-01-15T23:30:00.000Z'),
    })

    expect(result.days.map((day) => day.day)).toEqual(['2026-01-15', '2026-01-16'])
  })

  it('prunes days strictly before the 90-day retention cutoff after rolling up', async () => {
    const store = fakeStore()
    vi.mocked(store.pruneEventsBeforeDay).mockResolvedValue(4)

    const result = await runAnalyticsRollup({
      store,
      now: new Date('2026-11-30T12:00:00.000Z'),
    })

    expect(store.pruneEventsBeforeDay).toHaveBeenCalledWith({
      cutoffDay: '2026-09-01',
    })
    expect(result.retentionCutoffDay).toBe('2026-09-01')
    expect(result.pruned).toBe(4)

    const lastMarkOrder =
      vi.mocked(store.markRollupDay).mock.invocationCallOrder.at(-1) ?? 0
    const pruneOrder =
      vi.mocked(store.pruneEventsBeforeDay).mock.invocationCallOrder[0] ?? 0

    expect(lastMarkOrder).toBeGreaterThan(0)
    expect(pruneOrder).toBeGreaterThan(0)
    expect(lastMarkOrder).toBeLessThan(pruneOrder)
  })

  it('still prunes when there are no events to roll up', async () => {
    const store = fakeStore()

    await runAnalyticsRollup({
      store,
      now: new Date('2026-11-30T12:00:00.000Z'),
    })

    expect(store.pruneEventsBeforeDay).toHaveBeenCalledTimes(1)
  })
})
