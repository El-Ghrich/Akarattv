import { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { analyticsSchemaName } from '@/features/analytics/server/identifiers'
import { migrateAnalytics } from '@/features/analytics/server/migrate'
import {
  aggregateAnonymousEventsForDay,
  rollupDay,
} from '@/features/analytics/server/rollup'
import { createAnalyticsStore } from '@/features/analytics/server/store'
import { parseAnonymousEventBatch } from '@/features/analytics/server/validate'
import {
  buildAdvertiserCsv,
  summarizeAdPerformance,
  type AdDocumentInfo,
} from '@/features/analytics/lib/reporting'
import type {
  AnalyticsStore,
  AnonymousDailyAggregate,
  AnonymousEventFact,
  AnonymousEventRow,
  DailyAggregateRow,
} from '@/features/analytics/types'

const schema = 'analytics_anonymous_test'
const { quoted } = analyticsSchemaName(schema)
const pool = new Pool({ connectionString: process.env.ANALYTICS_DATABASE_URL })
const store = createAnalyticsStore(pool, schema)
const occurredAt = () => new Date('2026-11-29T12:00:00.000Z')

const eventsOf = (result: ReturnType<typeof parseAnonymousEventBatch>) =>
  result.ok ? result.events : []

const anonymousRow = (
  overrides: Partial<AnonymousEventRow> = {},
): AnonymousEventRow => ({
  eventId: '11111111-1111-4111-8111-111111111111',
  occurredAt: occurredAt(),
  entityType: 'article',
  entityId: '7',
  eventType: 'article_view',
  locale: 'fr',
  slot: null,
  ...overrides,
})

const fact = (overrides: Partial<AnonymousEventFact> = {}): AnonymousEventFact => ({
  entityType: 'article',
  entityId: '7',
  eventType: 'article_view',
  locale: 'fr',
  slot: null,
  ...overrides,
})

const aggregate = (
  overrides: Partial<DailyAggregateRow> = {},
): DailyAggregateRow => ({
  day: '2026-11-29',
  entityType: 'ad',
  entityId: '1',
  eventType: 'ad_view',
  locale: 'fr',
  slot: 'sidebar',
  views: 10,
  clicks: 0,
  uniqueVisitors: 4,
  source: 'consent',
  ...overrides,
})

beforeAll(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${quoted} CASCADE`)
  await migrateAnalytics(pool, schema)
})

beforeEach(async () => {
  await pool.query(
    `TRUNCATE TABLE ${quoted}.analytics_events,
                    ${quoted}.analytics_anonymous_events,
                    ${quoted}.analytics_anonymous_daily,
                    ${quoted}.analytics_rate_limits,
                    ${quoted}.analytics_click_claims,
                    ${quoted}.analytics_daily_aggregates,
                    ${quoted}.analytics_rollup_days`,
  )
})

afterAll(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${quoted} CASCADE`)
  await pool.end()
})

describe('anonymous schema', () => {
  it('stores anonymous events without identity or device columns', async () => {
    const eventColumns = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'analytics_anonymous_events'`,
      [schema],
    )
    const dailyColumns = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'analytics_anonymous_daily'`,
      [schema],
    )

    expect(eventColumns.rows.map((row) => row.column_name)).toEqual([
      'event_id',
      'occurred_at',
      'entity_type',
      'entity_id',
      'event_type',
      'locale',
      'slot',
    ])
    expect(dailyColumns.rows.map((row) => row.column_name)).not.toContain('unique_visitors')
    expect(dailyColumns.rows.map((row) => row.column_name)).not.toContain('visitor_hash')
  }, 30_000)
})

describe('parseAnonymousEventBatch', () => {
  const body = (events: unknown[]) => ({ events })

  it('accepts the minimal anonymous event shape', () => {
    const result = parseAnonymousEventBatch(
      body([
        {
          eventId: anonymousRow().eventId,
          occurredAt: occurredAt().toISOString(),
          entityType: 'article',
          entityId: '7',
          eventType: 'article_view',
          locale: 'fr',
        },
      ]),
      new Date('2026-11-29T12:00:01.000Z'),
    )

    expect(result).toEqual({
      ok: true,
      events: [
        {
          eventId: anonymousRow().eventId,
          occurredAt: new Date('2026-11-29T12:00:00.000Z'),
          entityType: 'article',
          entityId: '7',
          eventType: 'article_view',
          locale: 'fr',
          slot: null,
        },
      ],
    })
  })

  it('drops events that smuggle identity fields into the anonymous stream', () => {
    const result = parseAnonymousEventBatch(
      body([
        {
          ...anonymousRow(),
          occurredAt: occurredAt().toISOString(),
          visitorHash: 'a'.repeat(32),
        },
        {
          ...anonymousRow(),
          occurredAt: occurredAt().toISOString(),
          pagePath: '/fr/articles/market',
        },
        {
          ...anonymousRow(),
          occurredAt: occurredAt().toISOString(),
          deviceClass: 'desktop',
        },
        {
          ...anonymousRow(),
          occurredAt: occurredAt().toISOString(),
          eventId: anonymousRow().eventId,
        },
      ]),
      new Date('2026-11-29T12:00:01.000Z'),
    )

    expect(eventsOf(result)).toHaveLength(1)
  })

  it('requires a slot for ad events and rejects invalid dates', () => {
    const now = new Date('2026-11-29T12:00:01.000Z')
    const base = {
      eventId: anonymousRow().eventId,
      occurredAt: occurredAt().toISOString(),
      entityType: 'ad',
      entityId: '1',
      eventType: 'ad_view',
      locale: 'fr',
    }

    expect(eventsOf(parseAnonymousEventBatch(body([base]), now))).toHaveLength(0)
    expect(
      parseAnonymousEventBatch(
        body([{ ...base, slot: 'sidebar', occurredAt: 'not-a-date' }]),
        now,
      ).ok,
    ).toBe(true)
    expect(
      eventsOf(
        parseAnonymousEventBatch(
          body([{ ...base, slot: 'sidebar', occurredAt: '2020-01-01T00:00:00.000Z' }]),
          now,
        ),
      ),
    ).toHaveLength(0)
  })
})

describe('anonymous store', () => {
  it('writes an event once and ignores a repeated event id', async () => {
    await expect(store.writeAnonymousEvents([anonymousRow()])).resolves.toBe(1)
    await expect(store.writeAnonymousEvents([anonymousRow()])).resolves.toBe(0)

    const result = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM ${quoted}.analytics_anonymous_events`,
    )

    expect(result.rows[0]?.count).toBe('1')
  }, 30_000)

  it('reads both streams with a source tag and never exposes anonymous uniques', async () => {
    await store.writeDailyAggregates([
      {
        day: '2026-11-29',
        entityType: 'article',
        entityId: '7',
        eventType: 'article_view',
        locale: 'fr',
        slot: '',
        views: 3,
        clicks: 0,
        uniqueVisitors: 2,
      },
    ])
    const anonymous: AnonymousDailyAggregate = {
      day: '2026-11-29',
      entityType: 'article',
      entityId: '7',
      eventType: 'article_view',
      locale: 'fr',
      slot: '',
      views: 9,
      clicks: 0,
    }

    await store.writeAnonymousDailyAggregates([anonymous])

    const rows = await store.readDailyAggregates({
      startDay: '2026-11-29',
      endDay: '2026-11-29',
      entityType: 'article',
    })

    expect(rows).toEqual([
      {
        day: '2026-11-29',
        entityType: 'article',
        entityId: '7',
        eventType: 'article_view',
        locale: 'fr',
        slot: '',
        views: 3,
        clicks: 0,
        uniqueVisitors: 2,
        source: 'consent',
      },
      {
        day: '2026-11-29',
        entityType: 'article',
        entityId: '7',
        eventType: 'article_view',
        locale: 'fr',
        slot: '',
        views: 9,
        clicks: 0,
        uniqueVisitors: 0,
        source: 'anonymous',
      },
    ])
  }, 30_000)

  it('prunes anonymous raw events only after their local day was rolled up', async () => {
    await store.writeAnonymousEvents([
      anonymousRow({
        eventId: '11111111-1111-4111-8111-111111111111',
        occurredAt: new Date('2026-01-01T12:00:00.000Z'),
      }),
      anonymousRow({
        eventId: '22222222-2222-4222-8222-222222222222',
        occurredAt: new Date('2026-01-20T12:00:00.000Z'),
      }),
    ])

    await expect(
      store.pruneAnonymousEventsBeforeDay({ cutoffDay: '2026-01-10' }),
    ).resolves.toBe(0)
    await store.markRollupDay('2026-01-01')
    await expect(
      store.pruneAnonymousEventsBeforeDay({ cutoffDay: '2026-01-10' }),
    ).resolves.toBe(1)

    const remaining = await pool.query<{ event_id: string }>(
      `SELECT event_id FROM ${quoted}.analytics_anonymous_events`,
    )

    expect(remaining.rows.map((row) => row.event_id)).toEqual([
      '22222222-2222-4222-8222-222222222222',
    ])
  }, 30_000)
})

describe('anonymous rollup', () => {
  it('counts views and clicks without tracking visitors', () => {
    const rows = aggregateAnonymousEventsForDay('2026-11-29', [
      fact(),
      fact(),
      fact({ eventType: 'ad_click', entityType: 'ad', entityId: '1', slot: 'sidebar' }),
    ])

    expect(rows).toEqual([
      {
        day: '2026-11-29',
        entityType: 'ad',
        entityId: '1',
        eventType: 'ad_click',
        locale: 'fr',
        slot: 'sidebar',
        views: 0,
        clicks: 1,
      },
      {
        day: '2026-11-29',
        entityType: 'article',
        entityId: '7',
        eventType: 'article_view',
        locale: 'fr',
        slot: '',
        views: 2,
        clicks: 0,
      },
    ])
  })

  it('rolls up both streams and marks the day once', async () => {
    const baseStore = createAnalyticsStore(pool, schema)
    const fake: AnalyticsStore = {
      ...baseStore,
      readEventsForDay: vi.fn().mockResolvedValue([]),
      writeDailyAggregates: vi.fn().mockResolvedValue(0),
      readAnonymousEventsForDay: vi.fn().mockResolvedValue([fact()]),
      writeAnonymousDailyAggregates: vi.fn().mockResolvedValue(1),
      markRollupDay: vi.fn().mockResolvedValue(undefined),
    }

    await expect(rollupDay(fake, '2026-11-29')).resolves.toEqual({
      day: '2026-11-29',
      events: 0,
      rows: 0,
      anonymousEvents: 1,
      anonymousRows: 1,
    })
    expect(fake.writeAnonymousDailyAggregates).toHaveBeenCalledWith(
      aggregateAnonymousEventsForDay('2026-11-29', [fact()]),
    )
    expect(fake.markRollupDay).toHaveBeenCalledTimes(1)
  })
})

describe('reporting split', () => {
  const ad: AdDocumentInfo = {
    adId: '1',
    adName: 'Ad One',
    advertiserId: '10',
    advertiserName: 'Acme',
    status: 'active',
    slot: 'sidebar',
    startDate: null,
    endDate: null,
  }
  const days = ['2026-11-29']

  it('sums both streams and keeps their views and clicks separate', () => {
    const [summary] = summarizeAdPerformance(
      [
        aggregate({ eventType: 'ad_view', views: 10, source: 'consent' }),
        aggregate({ eventType: 'ad_view', views: 4, source: 'anonymous' }),
        aggregate({
          eventType: 'ad_click',
          views: 0,
          clicks: 3,
          uniqueVisitors: 2,
          source: 'consent',
        }),
        aggregate({
          eventType: 'ad_click',
          views: 0,
          clicks: 1,
          uniqueVisitors: 0,
          source: 'anonymous',
        }),
      ],
      [ad],
      days,
    )

    expect(summary).toMatchObject({
      views: 14,
      clicks: 4,
      consentedViews: 10,
      anonymousViews: 4,
      consentedClicks: 3,
      anonymousClicks: 1,
    })
    expect(summary?.slots).toEqual([
      {
        slot: 'sidebar',
        views: 14,
        clicks: 4,
        ctrPercent: (4 / 14) * 100,
        consentedViews: 10,
        anonymousViews: 4,
        consentedClicks: 3,
        anonymousClicks: 1,
      },
    ])
  })

  it('exports combined totals plus explicit split columns', () => {
    const performance = summarizeAdPerformance(
      [
        aggregate({ eventType: 'ad_view', views: 10, source: 'consent' }),
        aggregate({ eventType: 'ad_view', views: 4, source: 'anonymous' }),
      ],
      [ad],
      days,
    )
    const csv = buildAdvertiserCsv({
      advertiserName: 'Acme',
      period: { startDay: days[0] ?? '', endDay: days[0] ?? '' },
      ads: performance,
    })

    expect(csv).toContain(
      'Advertiser,Ad,Slot,Period,Views,Clicks,CTR,Views consented,Views anonymous,Clicks consented,Clicks anonymous',
    )
    expect(csv).toContain('Acme,Ad One,sidebar,2026-11-29 to 2026-11-29,14,0,0.00%,10,4,0,0')
  })
})
