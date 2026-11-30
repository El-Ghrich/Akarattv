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
                    ${quoted}.analytics_click_claims`,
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
})
