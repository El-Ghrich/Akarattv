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
  it('creates all seven tables and their indexes, and is idempotent', async () => {
    await migrateAnalytics(pool, schema)
    await migrateAnalytics(pool, schema)

    const tables = await pool.query<{ tablename: string }>(
      `SELECT tablename FROM pg_tables WHERE schemaname = $1 ORDER BY tablename`,
      [schema],
    )

    expect(tables.rows.map((row) => row.tablename)).toEqual([
      'analytics_anonymous_daily',
      'analytics_anonymous_events',
      'analytics_click_claims',
      'analytics_daily_aggregates',
      'analytics_events',
      'analytics_rate_limits',
      'analytics_rollup_days',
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

  it('creates the daily aggregate table keyed by every reporting dimension', async () => {
    const columns = await pool.query<{
      column_name: string
      data_type: string
      is_nullable: 'YES' | 'NO'
    }>(
      `SELECT column_name, data_type, is_nullable
       FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'analytics_daily_aggregates'
       ORDER BY ordinal_position`,
      [schema],
    )

    expect(columns.rows).toEqual([
      { column_name: 'day', data_type: 'date', is_nullable: 'NO' },
      { column_name: 'entity_type', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'entity_id', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'event_type', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'locale', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'slot', data_type: 'text', is_nullable: 'NO' },
      { column_name: 'views', data_type: 'integer', is_nullable: 'NO' },
      { column_name: 'clicks', data_type: 'integer', is_nullable: 'NO' },
      { column_name: 'unique_visitors', data_type: 'integer', is_nullable: 'NO' },
      { column_name: 'updated_at', data_type: 'timestamp with time zone', is_nullable: 'NO' },
    ])

    const primaryKey = await pool.query<{ column_name: string }>(
      `SELECT key_column_usage.column_name
       FROM information_schema.table_constraints
       JOIN information_schema.key_column_usage
         ON key_column_usage.constraint_schema = table_constraints.constraint_schema
        AND key_column_usage.constraint_name = table_constraints.constraint_name
        AND key_column_usage.table_name = table_constraints.table_name
       WHERE table_constraints.table_schema = $1
         AND table_constraints.table_name = 'analytics_daily_aggregates'
         AND table_constraints.constraint_type = 'PRIMARY KEY'
       ORDER BY key_column_usage.ordinal_position`,
      [schema],
    )

    expect(primaryKey.rows.map((row) => row.column_name)).toEqual([
      'day',
      'entity_type',
      'entity_id',
      'event_type',
      'locale',
      'slot',
    ])
  }, 30_000)

  it('creates the rollup day marker table', async () => {
    const columns = await pool.query<{ column_name: string; data_type: string }>(
      `SELECT column_name, data_type
       FROM information_schema.columns
       WHERE table_schema = $1 AND table_name = 'analytics_rollup_days'
       ORDER BY ordinal_position`,
      [schema],
    )

    expect(columns.rows).toEqual([
      { column_name: 'day', data_type: 'date' },
      { column_name: 'rolled_up_at', data_type: 'timestamp with time zone' },
    ])

    const primaryKey = await pool.query<{ column_name: string }>(
      `SELECT key_column_usage.column_name
       FROM information_schema.table_constraints
       JOIN information_schema.key_column_usage
         ON key_column_usage.constraint_schema = table_constraints.constraint_schema
        AND key_column_usage.constraint_name = table_constraints.constraint_name
        AND key_column_usage.table_name = table_constraints.table_name
       WHERE table_constraints.table_schema = $1
         AND table_constraints.table_name = 'analytics_rollup_days'
         AND table_constraints.constraint_type = 'PRIMARY KEY'
       ORDER BY key_column_usage.ordinal_position`,
      [schema],
    )

    expect(primaryKey.rows.map((row) => row.column_name)).toEqual(['day'])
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
