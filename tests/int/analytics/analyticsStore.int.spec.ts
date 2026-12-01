import { Pool } from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import { analyticsSchemaName } from '@/features/analytics/server/identifiers'
import { migrateAnalytics } from '@/features/analytics/server/migrate'
import { createAnalyticsStore } from '@/features/analytics/server/store'
import type { AnalyticsEventRow } from '@/features/analytics/types'

const schema = 'analytics_store_test'
const { quoted } = analyticsSchemaName(schema)
const pool = new Pool({ connectionString: process.env.ANALYTICS_DATABASE_URL })
const store = createAnalyticsStore(pool, schema)

const event: AnalyticsEventRow = {
  eventType: 'ad_view',
  occurredAt: new Date('2026-11-29T12:00:00.000Z'),
  entityType: 'ad',
  entityId: 'ad-374',
  slot: 'article-end',
  pagePath: '/fr/articles/market',
  locale: 'fr',
  deviceClass: 'desktop',
  referrerType: 'search',
  visitorHash: 'a'.repeat(32),
  eventCountry: 'FR',
}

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

describe('analytics store', () => {
  it('writes a complete event row in one batch', async () => {
    const written = await store.writeEvents([
      event,
      { ...event, eventType: 'article_view', entityType: 'article', entityId: 'article-1', slot: null },
    ])

    expect(written).toBe(2)

    const result = await pool.query<Record<string, unknown>>(
      `SELECT event_type, occurred_at, entity_type, entity_id, slot, page_path, locale,
              device_class, referrer_type, visitor_hash, event_country
       FROM ${quoted}.analytics_events ORDER BY entity_id`,
    )

    expect(result.rows).toEqual([
      {
        event_type: 'ad_view',
        occurred_at: new Date(event.occurredAt),
        entity_type: 'ad',
        entity_id: 'ad-374',
        slot: 'article-end',
        page_path: event.pagePath,
        locale: event.locale,
        device_class: event.deviceClass,
        referrer_type: event.referrerType,
        visitor_hash: event.visitorHash,
        event_country: event.eventCountry,
      },
      {
        event_type: 'article_view',
        occurred_at: new Date(event.occurredAt),
        entity_type: 'article',
        entity_id: 'article-1',
        slot: null,
        page_path: event.pagePath,
        locale: event.locale,
        device_class: event.deviceClass,
        referrer_type: event.referrerType,
        visitor_hash: event.visitorHash,
        event_country: event.eventCountry,
      },
    ])
  }, 30_000)

  it('skips an empty batch without touching the database', async () => {
    await expect(store.writeEvents([])).resolves.toBe(0)

    const result = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM ${quoted}.analytics_events`,
    )

    expect(result.rows[0]?.count).toBe('0')
  }, 30_000)

  it('allows up to the limit then blocks inside the same window', async () => {
    const args = {
      ipHash: 'b'.repeat(16),
      now: new Date('2026-11-29T12:00:00.000Z'),
      limit: 2,
      windowMs: 300_000,
      blockMs: 900_000,
    }

    await expect(store.consumeRateLimit(args)).resolves.toBe(true)
    await expect(store.consumeRateLimit(args)).resolves.toBe(true)
    await expect(store.consumeRateLimit(args)).resolves.toBe(false)

    const result = await pool.query<{ event_count: number; blocked_until: Date | null }>(
      `SELECT event_count, blocked_until FROM ${quoted}.analytics_rate_limits WHERE ip_hash = $1`,
      [args.ipHash],
    )

    expect(result.rows[0]?.event_count).toBe(3)
    expect(result.rows[0]?.blocked_until).toBeInstanceOf(Date)
  }, 30_000)

  it('resets the counter after the window passes', async () => {
    const now = new Date('2026-11-29T12:00:00.000Z')
    const args = {
      ipHash: 'c'.repeat(16),
      limit: 1,
      windowMs: 300_000,
      blockMs: 900_000,
    }

    await expect(store.consumeRateLimit({ ...args, now })).resolves.toBe(true)
    await expect(store.consumeRateLimit({ ...args, now })).resolves.toBe(false)
    await expect(
      store.consumeRateLimit({ ...args, now: new Date(now.getTime() + 900_001) }),
    ).resolves.toBe(true)

    const result = await pool.query<{ event_count: number }>(
      `SELECT event_count FROM ${quoted}.analytics_rate_limits WHERE ip_hash = $1`,
      [args.ipHash],
    )

    expect(result.rows[0]?.event_count).toBe(1)
  }, 30_000)

  it('claims only the first repeated click inside the dedupe window', async () => {
    const now = new Date('2026-11-29T12:00:00.000Z')
    const args = {
      dedupeMs: 5_000,
      entityId: '42',
      now,
      slot: 'in-article-1',
      visitorHash: 'd'.repeat(32),
    }

    await expect(store.claimClick(args)).resolves.toBe(true)
    await expect(
      store.claimClick({ ...args, now: new Date(now.getTime() + 1_000) }),
    ).resolves.toBe(false)
    await expect(
      store.claimClick({ ...args, now: new Date(now.getTime() + 5_001) }),
    ).resolves.toBe(true)

    const result = await pool.query<{ claimed_at: Date }>(
      `SELECT claimed_at FROM ${quoted}.analytics_click_claims
       WHERE visitor_hash = $1 AND entity_id = $2 AND slot = $3`,
      [args.visitorHash, args.entityId, args.slot],
    )

    expect(result.rows).toHaveLength(1)
    expect(result.rows[0]?.claimed_at).toEqual(new Date(now.getTime() + 5_001))
  }, 30_000)

  it('claims the same ad separately in different slots', async () => {
    const args = {
      dedupeMs: 5_000,
      entityId: '42',
      now: new Date('2026-11-29T12:00:00.000Z'),
      visitorHash: 'e'.repeat(32),
    }

    await expect(store.claimClick({ ...args, slot: 'top-banner' })).resolves.toBe(true)
    await expect(store.claimClick({ ...args, slot: 'article-end' })).resolves.toBe(true)
  }, 30_000)

  it('reads only raw events inside the requested UTC window', async () => {
    await store.writeEvents([
      { ...event, occurredAt: new Date('2026-01-15T08:59:59.999Z'), entityId: 'before' },
      { ...event, occurredAt: new Date('2026-01-15T09:00:00.000Z'), entityId: 'start' },
      { ...event, occurredAt: new Date('2026-01-15T10:59:59.999Z'), entityId: 'inside' },
      { ...event, occurredAt: new Date('2026-01-15T11:00:00.000Z'), entityId: 'end' },
    ])

    const facts = await store.readEventsForDay({
      startUtc: new Date('2026-01-15T09:00:00.000Z'),
      endUtc: new Date('2026-01-15T11:00:00.000Z'),
    })

    expect(facts).toEqual([
      {
        eventType: 'ad_view',
        entityType: 'ad',
        entityId: 'start',
        locale: 'fr',
        slot: 'article-end',
        visitorHash: event.visitorHash,
      },
      {
        eventType: 'ad_view',
        entityType: 'ad',
        entityId: 'inside',
        locale: 'fr',
        slot: 'article-end',
        visitorHash: event.visitorHash,
      },
    ])
  }, 30_000)

  it('replaces daily aggregates on conflict instead of adding to them', async () => {
    const aggregate = {
      day: '2026-01-15',
      entityType: 'article' as const,
      entityId: 'article-1',
      eventType: 'article_view' as const,
      locale: 'fr' as const,
      slot: '',
      views: 1,
      clicks: 0,
      uniqueVisitors: 1,
    }

    await expect(store.writeDailyAggregates([aggregate])).resolves.toBe(1)
    await expect(
      store.writeDailyAggregates([{ ...aggregate, views: 5, uniqueVisitors: 3 }]),
    ).resolves.toBe(1)

    const result = await pool.query<Record<string, unknown>>(
      `SELECT day::text AS day, entity_type, entity_id, event_type, locale, slot,
              views, clicks, unique_visitors
       FROM ${quoted}.analytics_daily_aggregates`,
    )

    expect(result.rows).toEqual([
      {
        day: '2026-01-15',
        entity_type: 'article',
        entity_id: 'article-1',
        event_type: 'article_view',
        locale: 'fr',
        slot: '',
        views: 5,
        clicks: 0,
        unique_visitors: 3,
      },
    ])
  }, 30_000)

  it('keeps ad slots as separate aggregate rows', async () => {
    const aggregate = {
      day: '2026-01-15',
      entityType: 'ad' as const,
      entityId: 'ad-1',
      eventType: 'ad_view' as const,
      locale: 'ar' as const,
      slot: 'top-banner',
      views: 2,
      clicks: 0,
      uniqueVisitors: 2,
    }

    await store.writeDailyAggregates([
      aggregate,
      { ...aggregate, slot: 'article-end', views: 1, uniqueVisitors: 1 },
    ])

    const result = await pool.query<{ slot: string }>(
      `SELECT slot FROM ${quoted}.analytics_daily_aggregates ORDER BY slot`,
    )

    expect(result.rows.map((row) => row.slot)).toEqual(['article-end', 'top-banner'])
  }, 30_000)

  it('marks a rollup day idempotently', async () => {
    await store.markRollupDay('2026-01-15')
    await store.markRollupDay('2026-01-15')

    const result = await pool.query<{ day: string }>(
      `SELECT day::text AS day FROM ${quoted}.analytics_rollup_days`,
    )

    expect(result.rows).toEqual([{ day: '2026-01-15' }])
  }, 30_000)

  it('prunes only old raw events whose local day was aggregated', async () => {
    const write = (occurredAt: Date, entityId: string) =>
      store.writeEvents([{ ...event, occurredAt, entityId }])

    await write(new Date('2026-01-01T12:00:00.000Z'), 'old-aggregated')
    await write(new Date('2026-01-02T12:00:00.000Z'), 'old-unaggregated')
    await write(new Date('2026-01-05T12:00:00.000Z'), 'recent-aggregated')

    await store.markRollupDay('2026-01-01')
    await store.markRollupDay('2026-01-05')

    await expect(store.pruneEventsBeforeDay({ cutoffDay: '2026-01-04' })).resolves.toBe(1)

    const firstPass = await pool.query<{ entity_id: string }>(
      `SELECT entity_id FROM ${quoted}.analytics_events ORDER BY entity_id`,
    )

    expect(firstPass.rows.map((row) => row.entity_id)).toEqual([
      'old-unaggregated',
      'recent-aggregated',
    ])

    await store.markRollupDay('2026-01-02')
    await expect(store.pruneEventsBeforeDay({ cutoffDay: '2026-01-04' })).resolves.toBe(1)

    const secondPass = await pool.query<{ entity_id: string }>(
      `SELECT entity_id FROM ${quoted}.analytics_events ORDER BY entity_id`,
    )

    expect(secondPass.rows.map((row) => row.entity_id)).toEqual(['recent-aggregated'])
  }, 30_000)
})
