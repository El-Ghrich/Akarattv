import type { Payload } from 'payload'

import { isAdminOrEditor } from '@/access'
import type { User } from '@/payload-types'

import {
  ANALYTICS_RATE_LIMIT,
  type AnalyticsEventRow,
  type AnalyticsStore,
  type AnonymousEventRow,
} from '../types'
import { gpcHeaderOptedOut, isAnonymousAnalyticsEnabled } from '../lib/anonymousFlag'
import { isBotUserAgent } from './botFilter'
import { entityKey, findValidEntityKeys } from './entityCheck'
import { countryFromHeaders, getClientIP, ipRateLimitHash, visitorHash } from './identity'
import { parseAnonymousEventBatch, parseEventBatch } from './validate'

export const INGEST_REASONS = [
  'accepted',
  'anonymous-disabled',
  'bot',
  'gpc',
  'cross-origin',
  'empty',
  'entity-error',
  'internal',
  'invalid',
  'no-entities',
  'rate-limited',
  'storage-error',
] as const

export type IngestReason = (typeof INGEST_REASONS)[number]

export type IngestResult = {
  accepted: number
  reason: IngestReason
}

export type IngestBatchArgs = {
  body: unknown
  headers: Headers
  now?: Date
  payload: Payload
  /** The route supplies its own origin so cross-origin beacons are dropped. */
  expectedOrigin?: string
  store: AnalyticsStore
}

const result = (reason: IngestReason, accepted = 0): IngestResult => ({ accepted, reason })

/**
 * Shared ingestion pipeline. It never throws: a beacon must not receive an
 * error or block page navigation, even when storage is unavailable.
 */
export async function ingestEventBatch({
  body,
  headers,
  now = new Date(),
  payload,
  expectedOrigin,
  store,
}: IngestBatchArgs): Promise<IngestResult> {
  if (isBotUserAgent(headers.get('user-agent'))) return result('bot')

  const origin = headers.get('origin')
  if (expectedOrigin && origin && origin !== expectedOrigin) return result('cross-origin')

  const parsed = parseEventBatch(body, now)
  if (!parsed.ok) return result('invalid')
  if (parsed.events.length === 0) return result('empty')

  const ip = getClientIP(headers)
  const userAgent = headers.get('user-agent') ?? ''

  let allowed = false
  try {
    allowed = await store.consumeRateLimit({
      ipHash: ipRateLimitHash(ip),
      now,
      ...ANALYTICS_RATE_LIMIT,
    })
  } catch {
    return result('storage-error')
  }

  if (!allowed) return result('rate-limited')

  try {
    const auth = typeof payload.auth === 'function' ? await payload.auth({ headers }) : null
    const user = auth?.user as User | null | undefined

    if (user && isAdminOrEditor({ req: { user } })) return result('internal')
  } catch {
    // A failed cookie lookup is treated like anonymous traffic; the beacon
    // still returns success and the event is judged on its own validity.
  }

  let events = parsed.events
  try {
    const validKeys = await findValidEntityKeys(payload, events)
    events = events.filter((event) => validKeys.has(entityKey(event)))
  } catch {
    return result('entity-error')
  }

  if (events.length === 0) return result('no-entities')

  const eventCountry = countryFromHeaders(headers)
  const rows: AnalyticsEventRow[] = events.map((event) => ({
    deviceClass: event.deviceClass,
    entityId: event.entityId,
    entityType: event.entityType,
    eventCountry,
    eventType: event.eventType,
    locale: event.locale,
    occurredAt: event.occurredAt,
    pagePath: event.pagePath,
    referrerType: event.referrerType,
    slot: event.slot,
    visitorHash: visitorHash(ip, userAgent, now),
  }))

  try {
    const accepted = await store.writeEvents(rows)

    return result(accepted > 0 ? 'accepted' : 'no-entities', accepted)
  } catch {
    return result('storage-error')
  }
}

/**
 * Anonymous ingestion never derives identity fields. The IP hash is used only
 * to stop abuse and GPC is an immediate opt-out; neither is written with the
 * event. This pipeline also never throws so a beacon cannot affect the page.
 */
export async function ingestAnonymousEventBatch({
  body,
  headers,
  now = new Date(),
  payload,
  expectedOrigin,
  store,
}: IngestBatchArgs): Promise<IngestResult> {
  if (!isAnonymousAnalyticsEnabled()) return result('anonymous-disabled')
  if (gpcHeaderOptedOut(headers)) return result('gpc')
  if (isBotUserAgent(headers.get('user-agent'))) return result('bot')

  const origin = headers.get('origin')
  if (expectedOrigin && origin && origin !== expectedOrigin) return result('cross-origin')

  const parsed = parseAnonymousEventBatch(body, now)
  if (!parsed.ok) return result('invalid')
  if (parsed.events.length === 0) return result('empty')

  let allowed = false
  try {
    allowed = await store.consumeRateLimit({
      ipHash: ipRateLimitHash(getClientIP(headers)),
      now,
      ...ANALYTICS_RATE_LIMIT,
    })
  } catch {
    return result('storage-error')
  }

  if (!allowed) return result('rate-limited')

  try {
    const auth = typeof payload.auth === 'function' ? await payload.auth({ headers }) : null
    const user = auth?.user as User | null | undefined

    if (user && isAdminOrEditor({ req: { user } })) return result('internal')
  } catch {
    // Cookie lookup failures are treated like ordinary anonymous traffic.
  }

  let events = parsed.events
  try {
    const validKeys = await findValidEntityKeys(payload, events)
    events = events.filter((event) => validKeys.has(entityKey(event)))
  } catch {
    return result('entity-error')
  }

  if (events.length === 0) return result('no-entities')

  const rows: AnonymousEventRow[] = events.map((event) => ({
    entityId: event.entityId,
    entityType: event.entityType,
    eventId: event.eventId,
    eventType: event.eventType,
    locale: event.locale,
    occurredAt: event.occurredAt,
    slot: event.slot,
  }))

  try {
    const accepted = await store.writeAnonymousEvents(rows)

    return result(accepted > 0 ? 'accepted' : 'no-entities', accepted)
  } catch {
    return result('storage-error')
  }
}
