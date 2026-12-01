import { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { analyticsSchemaName } from '@/features/analytics/server/identifiers'
import { migrateAnalytics } from '@/features/analytics/server/migrate'
import { createAnalyticsStore } from '@/features/analytics/server/store'
import type { AnalyticsDailyAggregate } from '@/features/analytics/types'

const schema = 'analytics_reads_test'
const { quoted } = analyticsSchemaName(schema)
const pool = new Pool({ connectionString: process.env.ANALYTICS_DATABASE_URL })
const store = createAnalyticsStore(pool, schema)

const aggregate = (
  overrides: Partial<AnalyticsDailyAggregate> = {},
): AnalyticsDailyAggregate => ({
  day: '2026-11-29',
  entityType: 'ad',
  entityId: '1',
  eventType: 'ad_view',
  locale: 'fr',
  slot: 'sidebar',
  views: 10,
  clicks: 0,
  uniqueVisitors: 4,
  ...overrides,
})

beforeAll(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${quoted} CASCADE`)
  await migrateAnalytics(pool, schema)
})

beforeEach(async () => {
  await pool.query(
    `TRUNCATE TABLE ${quoted}.analytics_events,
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

describe('readDailyAggregates', () => {
  beforeEach(async () => {
    await store.writeDailyAggregates([
      aggregate({ day: '2026-11-28' }),
      aggregate({ day: '2026-11-29', entityId: '1' }),
      aggregate({
        day: '2026-11-29',
        entityId: '1',
        eventType: 'ad_click',
        views: 0,
        clicks: 2,
        uniqueVisitors: 2,
      }),
      aggregate({ day: '2026-11-30', entityId: '2', slot: 'top-banner' }),
      aggregate({
        day: '2026-11-30',
        entityId: '7',
        entityType: 'article',
        eventType: 'article_view',
        locale: 'ar',
        slot: '',
      }),
      aggregate({ day: '2026-12-01' }),
    ])
  })

  it('reads only the inclusive local-day range', async () => {
    const rows = await store.readDailyAggregates({
      startDay: '2026-11-29',
      endDay: '2026-11-30',
      entityType: 'ad',
    })

    expect(rows.map((row) => [row.day, row.entityId, row.eventType])).toEqual([
      ['2026-11-29', '1', 'ad_click'],
      ['2026-11-29', '1', 'ad_view'],
      ['2026-11-30', '2', 'ad_view'],
    ])
  })

  it('filters by entity ids without losing the day ordering', async () => {
    const rows = await store.readDailyAggregates({
      startDay: '2026-11-28',
      endDay: '2026-12-01',
      entityType: 'ad',
      entityIds: ['1'],
    })

    expect(rows.map((row) => row.day)).toEqual(['2026-11-28', '2026-11-29', '2026-11-29', '2026-12-01'])
    expect(new Set(rows.map((row) => row.entityId))).toEqual(new Set(['1']))
  })

  it('returns the selected locale only', async () => {
    const rows = await store.readDailyAggregates({
      startDay: '2026-11-30',
      endDay: '2026-11-30',
      entityType: 'article',
      locale: 'ar',
    })

    expect(rows).toEqual([
      {
        day: '2026-11-30',
        entityType: 'article',
        entityId: '7',
        eventType: 'article_view',
        locale: 'ar',
        slot: '',
        views: 10,
        clicks: 0,
        uniqueVisitors: 4,
        source: 'consent',
      },
    ])
  })

  it('returns no rows for an empty entity id list instead of reading everything', async () => {
    await expect(
      store.readDailyAggregates({
        startDay: '2026-11-01',
        endDay: '2026-12-01',
        entityType: 'ad',
        entityIds: [],
      }),
    ).resolves.toEqual([])
  })

  it('normalises day values to YYYY-MM-DD strings', async () => {
    const rows = await store.readDailyAggregates({
      startDay: '2026-11-29',
      endDay: '2026-11-29',
      entityType: 'ad',
    })

    expect(rows.every((row) => typeof row.day === 'string')).toBe(true)
    expect(rows[0]?.day).toBe('2026-11-29')
  })
})
