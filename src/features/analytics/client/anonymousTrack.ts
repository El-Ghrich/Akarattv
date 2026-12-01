'use client'

import { hasGlobalPrivacyControl, isAnonymousAnalyticsEnabled } from '../lib/anonymousFlag'
import {
  ANALYTICS_MAX_BATCH_SIZE,
  type AnalyticsEntityType,
  type AnalyticsEventType,
  type AnalyticsLocale,
  type AnonymousEventRow,
} from '../types'

const ENDPOINT = '/api/anonymous-events'
const FLUSH_INTERVAL_MS = 5_000

export type AnonymousTrackInput = {
  entityId: string | number
  entityType: AnalyticsEntityType
  eventType: AnalyticsEventType
  locale: AnalyticsLocale
  slot?: string | null
}

let queue: AnonymousEventRow[] = []
let seen = new Set<string>()
let flushTimer: ReturnType<typeof setInterval> | null = null
let listenersAttached = false

const inBrowser = (): boolean => typeof window !== 'undefined' && typeof document !== 'undefined'

const randomEventId = (): string => {
  const uuid = globalThis.crypto?.randomUUID?.()
  if (uuid) return uuid

  // A random retry key only; it is never stored on the device or reused.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replaceAll(/[xy]/g, (character) => {
    const value = Math.floor(Math.random() * 16)
    const digit = character === 'x' ? value : (value & 0x3) | 0x8

    return digit.toString(16)
  })
}

const onPageHide = (): void => {
  void flushAnonymousAnalytics()
}

const onVisibilityChange = (): void => {
  if (document.visibilityState === 'hidden') void flushAnonymousAnalytics()
}

function ensureFlusher(): void {
  if (!inBrowser() || flushTimer) return

  flushTimer = setInterval(() => {
    void flushAnonymousAnalytics()
  }, FLUSH_INTERVAL_MS)

  if (!listenersAttached) {
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibilityChange)
    listenersAttached = true
  }
}

/**
 * Deliberately shares no event type with the consent tracker: there is no
 * page path, referrer, device class, cookie, visitor hash or dedupeKey here.
 * The random id exists only so a retried beacon cannot be counted twice.
 */
export function trackAnonymousEvent(input: AnonymousTrackInput): void {
  if (!inBrowser() || !isAnonymousAnalyticsEnabled() || hasGlobalPrivacyControl()) return

  const key = [
    input.eventType,
    input.entityType,
    String(input.entityId),
    input.eventType.startsWith('ad_') ? input.slot ?? '' : '',
  ].join(':')

  if (seen.has(key)) return
  seen.add(key)

  queue.push({
    entityId: String(input.entityId),
    entityType: input.entityType,
    eventId: randomEventId(),
    eventType: input.eventType,
    locale: input.locale,
    occurredAt: new Date(),
    slot: input.eventType.startsWith('ad_') ? input.slot ?? null : null,
  })
  ensureFlusher()

  if (queue.length >= ANALYTICS_MAX_BATCH_SIZE) void flushAnonymousAnalytics()
}

export async function flushAnonymousAnalytics(): Promise<void> {
  if (!inBrowser() || queue.length === 0) return

  const batch = queue
  queue = []
  const body = JSON.stringify({ events: batch })

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      if (navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return
    }
  } catch {
    // Fall through to the fetch path; analytics must never break navigation.
  }

  try {
    if (typeof fetch === 'function') {
      await fetch(ENDPOINT, {
        body,
        headers: { 'content-type': 'application/json' },
        keepalive: true,
        method: 'POST',
      })
    }
  } catch {
    // Anonymous measurement is best-effort and never surfaces errors.
  }
}

export function trackAnonymousAdView({
  adId,
  locale,
  slot,
}: {
  adId: string | number
  locale: AnalyticsLocale
  slot: string
}): void {
  trackAnonymousEvent({
    entityId: adId,
    entityType: 'ad',
    eventType: 'ad_view',
    locale,
    slot,
  })
}

export function trackAnonymousArticleView({
  articleId,
  locale,
}: {
  articleId: string | number
  locale: AnalyticsLocale
}): void {
  trackAnonymousEvent({
    entityId: articleId,
    entityType: 'article',
    eventType: 'article_view',
    locale,
  })
}

/** Test-only: drops queued events, dedupe keys, timer and listeners. */
export function resetAnonymousAnalyticsForTests(): void {
  queue = []
  seen = new Set()

  if (flushTimer) {
    clearInterval(flushTimer)
    flushTimer = null
  }

  if (listenersAttached && inBrowser()) {
    window.removeEventListener('pagehide', onPageHide)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    listenersAttached = false
  }
}
