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
}
