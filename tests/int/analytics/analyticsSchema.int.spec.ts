import { Pool } from 'pg'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { analyticsSchemaName } from '@/features/analytics/server/identifiers'
import { migrateAnalytics } from '@/features/analytics/server/migrate'

const schema = 'analytics_schema_test'
const { quoted } = analyticsSchemaName(schema)
const pool = new Pool({ connectionString: process.env.ANALYTICS_DATABASE_URL })

beforeAll(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${quoted} CASCADE`)
})

afterAll(async () => {
  await pool.query(`DROP SCHEMA IF EXISTS ${quoted} CASCADE`)
  await pool.end()
})

describe('analytics schema migration', () => {
  it('creates all three tables and their indexes, and is idempotent', async () => {
    await migrateAnalytics(pool, schema)
    await migrateAnalytics(pool, schema)

    const tables = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = $1 ORDER BY tablename`,
      [schema],
    )

    expect(tables.rows.map((row) => row.tablename)).toEqual([
      'analytics_click_claims',
      'analytics_events',
      'analytics_rate_limits',
    ])

    const eventIndexes = await pool.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND tablename = 'analytics_events' ORDER BY indexname`,
      [schema],
    )
    const claimIndexes = await pool.query<{ indexname: string }>(
      `SELECT indexname FROM pg_indexes WHERE schemaname = $1 AND tablename = 'analytics_click_claims' ORDER BY indexname`,
      [schema],
    )

    expect(eventIndexes.rows.map((row) => row.indexname)).toEqual(
      expect.arrayContaining([
        'analytics_events_time_idx',
        'analytics_events_type_entity_time_idx',
      ]),
    )
    expect(claimIndexes.rows.map((row) => row.indexname)).toContain(
      'analytics_click_claims_claimed_at_idx',
    )
  }, 30_000)

  it('rejects schema names that could inject SQL', () => {
    expect(() => analyticsSchemaName('public; DROP TABLE users')).toThrow(
      'ANALYTICS_SCHEMA may only contain letters, digits and underscores.',
    )
    expect(analyticsSchemaName('analytics_test')).toEqual({
      name: 'analytics_test',
      quoted: '"analytics_test"',
    })
  })

  it('does not store raw IPs or user agents', async () => {
    const eventColumns = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'analytics_events'`,
      [schema],
    )
    const rateLimitColumns = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'analytics_rate_limits'`,
      [schema],
    )
    const claimColumns = await pool.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'analytics_click_claims'`,
      [schema],
    )

    expect(eventColumns.rows.map((row) => row.column_name)).not.toContain('ip')
    expect(eventColumns.rows.map((row) => row.column_name)).not.toContain('user_agent')
    expect(rateLimitColumns.rows.map((row) => row.column_name)).toContain('ip_hash')
    expect(rateLimitColumns.rows.map((row) => row.column_name)).not.toContain('ip')
    expect(claimColumns.rows.map((row) => row.column_name)).toContain('visitor_hash')
    expect(claimColumns.rows.map((row) => row.column_name)).not.toContain('ip')
    expect(claimColumns.rows.map((row) => row.column_name)).not.toContain('user_agent')
  }, 30_000)
})
