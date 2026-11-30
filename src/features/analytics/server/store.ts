import { Pool } from 'pg'

import type {
  AnalyticsEventRow,
  AnalyticsStore,
  ClaimClickArgs,
  ConsumeRateLimitArgs,
} from '../types'
import { analyticsSchemaName } from './identifiers'

let sharedPool: Pool | undefined

/**
 * Reads the server-only Neon connection string. No `NEXT_PUBLIC_` prefix is
 * used, so this value is never inlined into client bundles.
 */
function analyticsPool(): Pool {
  const connectionString = process.env.ANALYTICS_DATABASE_URL

  if (!connectionString) {
    throw new Error('ANALYTICS_DATABASE_URL is not set. Analytics storage is disabled.')
  }

  sharedPool ??= new Pool({
    connectionString,
    idleTimeoutMillis: 10_000,
    max: 5,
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
  }
}

const getDefaultStore = (): AnalyticsStore => createAnalyticsStore(analyticsPool())

/** Used by the ingestion route; all analytics writes go through this object. */
export const analyticsStore: AnalyticsStore = {
  writeEvents: (events) => getDefaultStore().writeEvents(events),
  consumeRateLimit: (args) => getDefaultStore().consumeRateLimit(args),
  claimClick: (args) => getDefaultStore().claimClick(args),
}
