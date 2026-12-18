import { Pool } from 'pg'

import type {
  AnalyticsDailyAggregate,
  AnalyticsEventFact,
  AnalyticsEventRow,
  AnalyticsStore,
  AnonymousDailyAggregate,
  AnonymousEventFact,
  AnonymousEventRow,
  ClaimClickArgs,
  ConsumeRateLimitArgs,
  DailyAggregateRow,
  PruneEventsBeforeDayArgs,
  ReadDailyAggregatesArgs,
  ReadEventsForDayArgs,
} from '../types'
import { analyticsSchemaName } from './identifiers'
import { ANALYTICS_TIME_ZONE } from './timezone'

let sharedPool: Pool | undefined

/**
 * Reads the server-only analytics Postgres connection string. No `NEXT_PUBLIC_`
 * prefix is used, so this value is never inlined into client bundles.
 * Provider-agnostic (Neon/Supabase/local): configure via env.
 */
function analyticsPool(): Pool {
  const connectionString = process.env.ANALYTICS_DATABASE_URL

  if (!connectionString) {
    throw new Error('ANALYTICS_DATABASE_URL is not set. Analytics storage is disabled.')
  }

  const max = Number(process.env.ANALYTICS_POOL_MAX ?? 5)

  sharedPool ??= new Pool({
    connectionString,
    idleTimeoutMillis: 10_000,
    max: Number.isFinite(max) && max > 0 ? max : 5,
  })

  return sharedPool
}

export async function closeAnalyticsPool(): Promise<void> {
  if (!sharedPool) return

  await sharedPool.end()
  sharedPool = undefined
}

/**
 * The single storage boundary for analytics. Swapping Neon for a Redis buffer
 * or an external analytics store only requires changing this function.
 */
export function createAnalyticsStore(
  pool: Pool,
  schema = process.env.ANALYTICS_SCHEMA ?? 'public',
): AnalyticsStore {
  const { quoted } = analyticsSchemaName(schema)
  const eventsTable = `${quoted}.analytics_events`
  const limitsTable = `${quoted}.analytics_rate_limits`
  const claimsTable = `${quoted}.analytics_click_claims`
  const aggregatesTable = `${quoted}.analytics_daily_aggregates`
  const anonymousEventsTable = `${quoted}.analytics_anonymous_events`
  const anonymousAggregatesTable = `${quoted}.analytics_anonymous_daily`
  const rollupDaysTable = `${quoted}.analytics_rollup_days`

  const columns = [
    'event_type',
    'occurred_at',
    'entity_type',
    'entity_id',
    'slot',
    'page_path',
    'locale',
    'device_class',
    'referrer_type',
    'visitor_hash',
    'event_country',
  ] as const

  return {
    async writeEvents(events: readonly AnalyticsEventRow[]): Promise<number> {
      if (events.length === 0) return 0

      const values: Array<string | Date | null> = []

      for (const event of events) {
        values.push(
          event.eventType,
          event.occurredAt,
          event.entityType,
          event.entityId,
          event.slot,
          event.pagePath,
          event.locale,
          event.deviceClass,
          event.referrerType,
          event.visitorHash,
          event.eventCountry,
        )
      }

      const placeholders = events
        .map(
          (_, rowIndex) =>
            `(${columns.map((__, columnIndex) => `$${rowIndex * columns.length + columnIndex + 1}`).join(', ')})`,
        )
        .join(', ')

      await pool.query(
        `INSERT INTO ${eventsTable} (${columns.join(', ')}) VALUES ${placeholders}`,
        values,
      )

      return events.length
    },

    async consumeRateLimit({
      ipHash,
      now,
      limit,
      windowMs,
      blockMs,
    }: ConsumeRateLimitArgs): Promise<boolean> {
      const result = await pool.query<{ allowed: boolean }>(
        `INSERT INTO ${limitsTable} AS rate_limit
          (ip_hash, window_start, event_count, blocked_until)
         VALUES ($1, $2, 1, NULL)
         ON CONFLICT (ip_hash) DO UPDATE SET
           window_start = CASE
             WHEN rate_limit.window_start <= $2 - make_interval(secs => $4::double precision / 1000)
               THEN $2
             ELSE rate_limit.window_start
           END,
           event_count = CASE
             WHEN rate_limit.window_start <= $2 - make_interval(secs => $4::double precision / 1000)
               THEN 1
             ELSE rate_limit.event_count + 1
           END,
           blocked_until = CASE
             WHEN rate_limit.blocked_until > $2 THEN rate_limit.blocked_until
             WHEN (
               CASE
                 WHEN rate_limit.window_start <= $2 - make_interval(secs => $4::double precision / 1000)
                   THEN 1
                 ELSE rate_limit.event_count + 1
               END
             ) > $3 THEN $2 + make_interval(secs => $5::double precision / 1000)
             ELSE NULL
           END
         RETURNING blocked_until IS NULL OR blocked_until <= $2 AS allowed`,
        [ipHash, now, limit, windowMs, blockMs],
      )

      return result.rows[0]?.allowed === true
    },

    async claimClick({
      dedupeMs = 5_000,
      entityId,
      now,
      slot,
      visitorHash,
    }: ClaimClickArgs): Promise<boolean> {
      const result = await pool.query<{ claimed: boolean }>(
        `INSERT INTO ${claimsTable} AS claim
           (visitor_hash, entity_id, slot, claimed_at)
          VALUES ($1, $2, $3, $4)
          ON CONFLICT (visitor_hash, entity_id, slot) DO UPDATE
            SET claimed_at = EXCLUDED.claimed_at
          WHERE claim.claimed_at <= $4 - make_interval(secs => $5::double precision / 1000)
          RETURNING true AS claimed`,
        [visitorHash, entityId, slot, now, dedupeMs],
      )

      return result.rows[0]?.claimed === true
    },

    async readEventsForDay({
      startUtc,
      endUtc,
    }: ReadEventsForDayArgs): Promise<AnalyticsEventFact[]> {
      const result = await pool.query<AnalyticsEventFact>(
        `SELECT event_type AS "eventType",
                entity_type AS "entityType",
                entity_id AS "entityId",
                locale,
                slot,
                visitor_hash AS "visitorHash"
         FROM ${eventsTable}
         WHERE occurred_at >= $1 AND occurred_at < $2
         ORDER BY occurred_at, entity_id`,
        [startUtc, endUtc],
      )

      return result.rows
    },

    async readDailyAggregates({
      startDay,
      endDay,
      entityType,
      entityIds,
      locale,
      source = 'all',
    }: ReadDailyAggregatesArgs): Promise<DailyAggregateRow[]> {
      if (entityIds && entityIds.length === 0) return []

      const params: Array<string | string[]> = [startDay, endDay, entityType]
      const conditions = ['day >= $1::date', 'day <= $2::date', 'entity_type = $3']

      if (entityIds) {
        params.push([...entityIds])
        conditions.push(`entity_id = ANY($${params.length}::text[])`)
      }

      if (locale) {
        params.push(locale)
        conditions.push(`locale = $${params.length}`)
      }

      if (source !== 'all') {
        params.push(source)
        conditions.push(`source = $${params.length}`)
      }

      const result = await pool.query<DailyAggregateRow>(
        `SELECT day::text AS day,
                entity_type AS "entityType",
                entity_id AS "entityId",
                event_type AS "eventType",
                locale,
                slot,
                views,
                clicks,
                unique_visitors AS "uniqueVisitors",
                source
         FROM (
           SELECT day, entity_type, entity_id, event_type, locale, slot,
                  views, clicks, unique_visitors, 'consent' AS source
           FROM ${aggregatesTable}
           UNION ALL
           SELECT day, entity_type, entity_id, event_type, locale, slot,
                  views, clicks, 0 AS unique_visitors, 'anonymous' AS source
           FROM ${anonymousAggregatesTable}
         ) AS aggregates
         WHERE ${conditions.join(' AND ')}
         ORDER BY day, entity_id, entity_type, event_type, locale, slot,
                  CASE source WHEN 'consent' THEN 0 ELSE 1 END`,
        params,
      )

      return result.rows
    },

    async writeDailyAggregates(rows: readonly AnalyticsDailyAggregate[]): Promise<number> {
      if (rows.length === 0) return 0

      const columns = [
        'day',
        'entity_type',
        'entity_id',
        'event_type',
        'locale',
        'slot',
        'views',
        'clicks',
        'unique_visitors',
      ] as const
      const values: Array<string | number> = []

      for (const row of rows) {
        values.push(
          row.day,
          row.entityType,
          row.entityId,
          row.eventType,
          row.locale,
          row.slot,
          row.views,
          row.clicks,
          row.uniqueVisitors,
        )
      }

      const placeholders = rows
        .map(
          (_, rowIndex) =>
            `(${columns.map((__, columnIndex) => `$${rowIndex * columns.length + columnIndex + 1}`).join(', ')})`,
        )
        .join(', ')

      await pool.query(
        `INSERT INTO ${aggregatesTable} (${columns.join(', ')}) VALUES ${placeholders}
         ON CONFLICT (day, entity_type, entity_id, event_type, locale, slot) DO UPDATE SET
           views = EXCLUDED.views,
           clicks = EXCLUDED.clicks,
           unique_visitors = EXCLUDED.unique_visitors,
           updated_at = now()`,
        values,
      )

      return rows.length
    },

    async writeAnonymousEvents(events: readonly AnonymousEventRow[]): Promise<number> {
      if (events.length === 0) return 0

      const columns = [
        'event_id',
        'occurred_at',
        'entity_type',
        'entity_id',
        'event_type',
        'locale',
        'slot',
      ] as const
      const values: Array<string | Date | null> = []

      for (const event of events) {
        values.push(
          event.eventId,
          event.occurredAt,
          event.entityType,
          event.entityId,
          event.eventType,
          event.locale,
          event.slot,
        )
      }

      const placeholders = events
        .map(
          (_, rowIndex) =>
            `(${columns.map((__, columnIndex) => `$${rowIndex * columns.length + columnIndex + 1}`).join(', ')})`,
        )
        .join(', ')

      const result = await pool.query(
        `INSERT INTO ${anonymousEventsTable} (${columns.join(', ')}) VALUES ${placeholders}
         ON CONFLICT (event_id) DO NOTHING`,
        values,
      )

      return result.rowCount ?? 0
    },

    async readAnonymousEventsForDay({
      startUtc,
      endUtc,
    }: ReadEventsForDayArgs): Promise<AnonymousEventFact[]> {
      const result = await pool.query<AnonymousEventFact>(
        `SELECT entity_type AS "entityType",
                entity_id AS "entityId",
                event_type AS "eventType",
                locale,
                slot
         FROM ${anonymousEventsTable}
         WHERE occurred_at >= $1 AND occurred_at < $2
         ORDER BY occurred_at, entity_id`,
        [startUtc, endUtc],
      )

      return result.rows
    },

    async writeAnonymousDailyAggregates(
      rows: readonly AnonymousDailyAggregate[],
    ): Promise<number> {
      if (rows.length === 0) return 0

      const columns = [
        'day',
        'entity_type',
        'entity_id',
        'event_type',
        'locale',
        'slot',
        'views',
        'clicks',
      ] as const
      const values: Array<string | number> = []

      for (const row of rows) {
        values.push(
          row.day,
          row.entityType,
          row.entityId,
          row.eventType,
          row.locale,
          row.slot,
          row.views,
          row.clicks,
        )
      }

      const placeholders = rows
        .map(
          (_, rowIndex) =>
            `(${columns.map((__, columnIndex) => `$${rowIndex * columns.length + columnIndex + 1}`).join(', ')})`,
        )
        .join(', ')

      await pool.query(
        `INSERT INTO ${anonymousAggregatesTable} (${columns.join(', ')}) VALUES ${placeholders}
         ON CONFLICT (day, entity_type, entity_id, event_type, locale, slot) DO UPDATE SET
           views = EXCLUDED.views,
           clicks = EXCLUDED.clicks,
           updated_at = now()`,
        values,
      )

      return rows.length
    },

    async markRollupDay(day: string): Promise<void> {
      await pool.query(
        `INSERT INTO ${rollupDaysTable} (day) VALUES ($1)
         ON CONFLICT (day) DO UPDATE SET rolled_up_at = now()`,
        [day],
      )
    },

    async pruneEventsBeforeDay({ cutoffDay }: PruneEventsBeforeDayArgs): Promise<number> {
      const result = await pool.query(
        `DELETE FROM ${eventsTable} AS event
         WHERE (event.occurred_at AT TIME ZONE $2)::date < $1::date
           AND EXISTS (
             SELECT 1
             FROM ${rollupDaysTable} AS rolled_up
             WHERE rolled_up.day = (event.occurred_at AT TIME ZONE $2)::date
           )`,
        [cutoffDay, ANALYTICS_TIME_ZONE],
      )

      return result.rowCount ?? 0
    },

    async pruneAnonymousEventsBeforeDay({
      cutoffDay,
    }: PruneEventsBeforeDayArgs): Promise<number> {
      const result = await pool.query(
        `DELETE FROM ${anonymousEventsTable} AS event
         WHERE (event.occurred_at AT TIME ZONE $2)::date < $1::date
           AND EXISTS (
             SELECT 1
             FROM ${rollupDaysTable} AS rolled_up
             WHERE rolled_up.day = (event.occurred_at AT TIME ZONE $2)::date
           )`,
        [cutoffDay, ANALYTICS_TIME_ZONE],
      )

      return result.rowCount ?? 0
    },
  }
}

const getDefaultStore = (): AnalyticsStore => createAnalyticsStore(analyticsPool())

/** Used by the ingestion route; all analytics writes go through this object. */
export const analyticsStore: AnalyticsStore = {
  writeEvents: (events) => getDefaultStore().writeEvents(events),
  consumeRateLimit: (args) => getDefaultStore().consumeRateLimit(args),
  claimClick: (args) => getDefaultStore().claimClick(args),
  readEventsForDay: (args) => getDefaultStore().readEventsForDay(args),
  readDailyAggregates: (args) => getDefaultStore().readDailyAggregates(args),
  writeDailyAggregates: (rows) => getDefaultStore().writeDailyAggregates(rows),
  writeAnonymousEvents: (events) => getDefaultStore().writeAnonymousEvents(events),
  readAnonymousEventsForDay: (args) => getDefaultStore().readAnonymousEventsForDay(args),
  writeAnonymousDailyAggregates: (rows) =>
    getDefaultStore().writeAnonymousDailyAggregates(rows),
  markRollupDay: (day) => getDefaultStore().markRollupDay(day),
  pruneEventsBeforeDay: (args) => getDefaultStore().pruneEventsBeforeDay(args),
  pruneAnonymousEventsBeforeDay: (args) =>
    getDefaultStore().pruneAnonymousEventsBeforeDay(args),
}
