export const ANALYTICS_EVENT_TYPES = ['ad_view', 'ad_click', 'article_view'] as const
export type AnalyticsEventType = (typeof ANALYTICS_EVENT_TYPES)[number]

export const ANALYTICS_ENTITY_TYPES = ['ad', 'article'] as const
export type AnalyticsEntityType = (typeof ANALYTICS_ENTITY_TYPES)[number]

export const ANALYTICS_DEVICE_CLASSES = ['mobile', 'tablet', 'desktop'] as const
export type AnalyticsDeviceClass = (typeof ANALYTICS_DEVICE_CLASSES)[number]

export const ANALYTICS_REFERRER_TYPES = [
  'search',
  'social',
  'direct',
  'internal',
  'other',
] as const
export type AnalyticsReferrerType = (typeof ANALYTICS_REFERRER_TYPES)[number]

export const ANALYTICS_LOCALES = ['ar', 'fr'] as const
export type AnalyticsLocale = (typeof ANALYTICS_LOCALES)[number]

export const ANALYTICS_MAX_BATCH_SIZE = 50
export const ANALYTICS_MAX_BODY_BYTES = 64 * 1024
export const ANALYTICS_MAX_EVENT_AGE_MS = 24 * 60 * 60 * 1000
export const ANALYTICS_MAX_FUTURE_SKEW_MS = 5 * 60 * 1000
export const ANALYTICS_RATE_LIMIT = {
  blockMs: 15 * 60 * 1000,
  limit: 200,
  windowMs: 5 * 60 * 1000,
} as const

export const ANALYTICS_CLICK_DEDUPE_MS = 5_000
export const ANALYTICS_RETENTION_DAYS = 90

/** Aggregate rows use an empty slot for events that have no ad placement. */
export const ANALYTICS_EMPTY_SLOT = ''

/** A client event that passed shape validation, before identity/server fields. */
export type ValidatedEvent = {
  dedupeKey?: string
  deviceClass: AnalyticsDeviceClass
  entityId: string
  entityType: AnalyticsEntityType
  eventType: AnalyticsEventType
  locale: AnalyticsLocale
  occurredAt: Date
  pagePath: string
  referrerType: AnalyticsReferrerType
  slot: string | null
}

/** One row in the analytics database. IDs and server-derived fields are added before this. */
export type AnalyticsEventRow = {
  eventType: AnalyticsEventType
  occurredAt: Date | string
  entityType: AnalyticsEntityType
  entityId: string
  slot: string | null
  pagePath: string
  locale: AnalyticsLocale
  deviceClass: AnalyticsDeviceClass
  referrerType: AnalyticsReferrerType
  visitorHash: string
  eventCountry: string | null
}

/** A local calendar day in Africa/Casablanca and its half-open UTC window. */
export type AnalyticsDay = {
  /** YYYY-MM-DD in Africa/Casablanca. */
  day: string
  /** Inclusive UTC instant. */
  startUtc: Date
  /** Exclusive UTC instant. */
  endUtc: Date
}

/** The raw-event columns needed to rebuild one day of aggregates. */
export type AnalyticsEventFact = {
  eventType: AnalyticsEventType
  entityType: AnalyticsEntityType
  entityId: string
  locale: AnalyticsLocale
  slot: string | null
  visitorHash: string
}

/** One idempotent daily aggregate row, keyed by every reporting dimension. */
export type AnalyticsDailyAggregate = {
  day: string
  entityType: AnalyticsEntityType
  entityId: string
  eventType: AnalyticsEventType
  locale: AnalyticsLocale
  /** Empty string when the event has no ad slot. */
  slot: string
  views: number
  clicks: number
  uniqueVisitors: number
}

export type ReadEventsForDayArgs = {
  startUtc: Date
  endUtc: Date
}

export type PruneEventsBeforeDayArgs = {
  /** Raw events on local days strictly before this YYYY-MM-DD are eligible. */
  cutoffDay: string
}

export type ReadDailyAggregatesArgs = {
  /** Inclusive first local day, YYYY-MM-DD. */
  startDay: string
  /** Inclusive last local day, YYYY-MM-DD. */
  endDay: string
  entityType: AnalyticsEntityType
  /** Omit for every entity of this type. An empty list returns no rows. */
  entityIds?: readonly string[]
  locale?: AnalyticsLocale
}

export type ConsumeRateLimitArgs = {
  /** HMAC of the client IP. The raw IP is never stored. */
  ipHash: string
  now: Date
  limit: number
  windowMs: number
  blockMs: number
}

export type ClaimClickArgs = {
  dedupeMs?: number
  entityId: string
  now: Date
  slot: string
  visitorHash: string
}

export type AnalyticsStore = {
  writeEvents: (events: readonly AnalyticsEventRow[]) => Promise<number>
  consumeRateLimit: (args: ConsumeRateLimitArgs) => Promise<boolean>
  /** Atomically claims one click per visitor/ad/slot inside a short window. */
  claimClick: (args: ClaimClickArgs) => Promise<boolean>
  readEventsForDay: (args: ReadEventsForDayArgs) => Promise<AnalyticsEventFact[]>
  /** Reads rolled-up rows only; reporting never touches raw events. */
  readDailyAggregates: (args: ReadDailyAggregatesArgs) => Promise<AnalyticsDailyAggregate[]>
  /** Replaces matching day rows; safe to run repeatedly for the same day. */
  writeDailyAggregates: (rows: readonly AnalyticsDailyAggregate[]) => Promise<number>
  markRollupDay: (day: string) => Promise<void>
  /** Deletes only raw events on aggregated local days before the cutoff. */
  pruneEventsBeforeDay: (args: PruneEventsBeforeDayArgs) => Promise<number>
}
