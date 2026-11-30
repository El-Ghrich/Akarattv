import {
  ANALYTICS_DEVICE_CLASSES,
  ANALYTICS_ENTITY_TYPES,
  ANALYTICS_EVENT_TYPES,
  ANALYTICS_LOCALES,
  ANALYTICS_MAX_BATCH_SIZE,
  ANALYTICS_MAX_EVENT_AGE_MS,
  ANALYTICS_MAX_FUTURE_SKEW_MS,
  ANALYTICS_REFERRER_TYPES,
  type AnalyticsDeviceClass,
  type AnalyticsEntityType,
  type AnalyticsLocale,
  type AnalyticsReferrerType,
  type ValidatedEvent,
} from '../types'

const INTERNAL_PATH_PREFIXES = ['/admin', '/api', '/my-route', '/preview']
const PREVIEW_QUERY = /(?:^|[?&])(?:preview|draft|vercel-preview)=/i

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const trimmed = (value: unknown, maxLength: number): string | undefined => {
  if (typeof value !== 'string') return undefined
  const result = value.trim()

  return result && result.length <= maxLength ? result : undefined
}

const isOneOf = <T extends string>(values: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && values.includes(value as T)

/** Preview, draft and internal routes must never produce analytics events. */
export function isInternalPagePath(pagePath: string): boolean {
  if (PREVIEW_QUERY.test(pagePath)) return true

  const pathname = pagePath.split(/[?#]/, 1)[0]?.toLowerCase() ?? ''

  return INTERNAL_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

const normalizePagePath = (raw: string): string | undefined => {
  if (!raw.startsWith('/')) return undefined

  try {
    const pathname = new URL(raw, 'https://analytics.invalid').pathname

    return pathname && pathname.length <= 2000 ? pathname : undefined
  } catch {
    return undefined
  }
}

const parseEvent = (value: unknown, now: number): ValidatedEvent | undefined => {
  if (!isRecord(value)) return undefined

  const eventType = value.eventType
  if (!isOneOf(ANALYTICS_EVENT_TYPES, eventType)) return undefined
  if (!isOneOf(ANALYTICS_ENTITY_TYPES, value.entityType)) return undefined

  const entityId = trimmed(value.entityId, 200)
  const rawPagePath = trimmed(value.pagePath, 2000)
  const occurredAtValue = trimmed(value.occurredAt, 40)

  if (!entityId || !rawPagePath || !occurredAtValue) return undefined
  if (isInternalPagePath(rawPagePath)) return undefined

  const pagePath = normalizePagePath(rawPagePath)
  if (!pagePath) return undefined
  if (!/^\d{4}-\d{2}-\d{2}T/.test(occurredAtValue)) return undefined

  const timestamp = Date.parse(occurredAtValue)
  if (!Number.isFinite(timestamp)) return undefined
  if (timestamp < now - ANALYTICS_MAX_EVENT_AGE_MS) return undefined
  if (timestamp > now + ANALYTICS_MAX_FUTURE_SKEW_MS) return undefined

  if (!isOneOf(ANALYTICS_LOCALES, value.locale)) return undefined
  if (!isOneOf(ANALYTICS_DEVICE_CLASSES, value.deviceClass)) return undefined
  if (!isOneOf(ANALYTICS_REFERRER_TYPES, value.referrerType)) return undefined

  const slot = trimmed(value.slot, 100)
  const isAdEvent = eventType.startsWith('ad_')

  if (isAdEvent && !slot) return undefined

  const dedupeKey = trimmed(value.dedupeKey, 500)

  return {
    deviceClass: value.deviceClass as AnalyticsDeviceClass,
    entityId,
    entityType: value.entityType as AnalyticsEntityType,
    eventType,
    locale: value.locale as AnalyticsLocale,
    occurredAt: new Date(timestamp),
    pagePath,
    referrerType: value.referrerType as AnalyticsReferrerType,
    slot: isAdEvent ? slot ?? null : null,
    ...(dedupeKey ? { dedupeKey } : {}),
  }
}

export type ParsedEventBatch =
  | { ok: true; events: ValidatedEvent[] }
  | { ok: false; reason: 'invalid' }

/** Invalid individual events are dropped; valid events in the batch survive. */
export function parseEventBatch(body: unknown, now = new Date()): ParsedEventBatch {
  if (!isRecord(body) || !Array.isArray(body.events)) return { ok: false, reason: 'invalid' }
  if (body.events.length > ANALYTICS_MAX_BATCH_SIZE) return { ok: false, reason: 'invalid' }

  const timestamp = now.getTime()

  return {
    events: body.events.flatMap((entry) => {
      const event = parseEvent(entry, timestamp)

      return event && !isInternalPagePath(event.pagePath) ? [event] : []
    }),
    ok: true,
  }
}
