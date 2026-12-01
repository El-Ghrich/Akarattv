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
  type AnonymousEventRow,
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

const ANONYMOUS_EVENT_KEYS = new Set([
  'entityId',
  'entityType',
  'eventId',
  'eventType',
  'locale',
  'occurredAt',
  'slot',
])
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/**
 * Anonymous events use an allow-list rather than a deny-list: any unexpected
 * field, including an identity or context field, drops the whole event.
 */
const parseAnonymousEvent = (value: unknown, now: number): AnonymousEventRow | undefined => {
  if (!isRecord(value)) return undefined
  if (Object.keys(value).some((key) => !ANONYMOUS_EVENT_KEYS.has(key))) return undefined

  const eventId = trimmed(value.eventId, 40)
  if (!eventId || !UUID_PATTERN.test(eventId)) return undefined

  const eventType = value.eventType
  if (!isOneOf(ANALYTICS_EVENT_TYPES, eventType)) return undefined
  if (!isOneOf(ANALYTICS_ENTITY_TYPES, value.entityType)) return undefined

  const entityId = trimmed(value.entityId, 200)
  const occurredAtValue = trimmed(value.occurredAt, 40)
  if (!entityId || !occurredAtValue || !/^\d{4}-\d{2}-\d{2}T/.test(occurredAtValue)) {
    return undefined
  }

  const timestamp = Date.parse(occurredAtValue)
  if (!Number.isFinite(timestamp)) return undefined
  if (timestamp < now - ANALYTICS_MAX_EVENT_AGE_MS) return undefined
  if (timestamp > now + ANALYTICS_MAX_FUTURE_SKEW_MS) return undefined
  if (!isOneOf(ANALYTICS_LOCALES, value.locale)) return undefined

  const slot = trimmed(value.slot, 100)
  if (eventType.startsWith('ad_') && !slot) return undefined

  return {
    entityId,
    entityType: value.entityType as AnonymousEventRow['entityType'],
    eventId,
    eventType,
    locale: value.locale as AnonymousEventRow['locale'],
    occurredAt: new Date(timestamp),
    slot: eventType.startsWith('ad_') ? slot ?? null : null,
  }
}

export type ParsedAnonymousEventBatch =
  | { ok: true; events: AnonymousEventRow[] }
  | { ok: false; reason: 'invalid' }

/** Repeated random ids within one batch are retries, not two independent events. */
export function parseAnonymousEventBatch(
  body: unknown,
  now = new Date(),
): ParsedAnonymousEventBatch {
  if (!isRecord(body) || !Array.isArray(body.events)) return { ok: false, reason: 'invalid' }
  if (body.events.length > ANALYTICS_MAX_BATCH_SIZE) return { ok: false, reason: 'invalid' }

  const timestamp = now.getTime()
  const seen = new Set<string>()
  const events: AnonymousEventRow[] = []

  for (const entry of body.events) {
    const event = parseAnonymousEvent(entry, timestamp)
    if (!event || seen.has(event.eventId)) continue

    seen.add(event.eventId)
    events.push(event)
  }

  return { events, ok: true }
}
