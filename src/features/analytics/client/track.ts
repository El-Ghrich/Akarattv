'use client'

import {
  ANALYTICS_MAX_BATCH_SIZE,
  type AnalyticsEntityType,
  type AnalyticsEventType,
  type AnalyticsLocale,
  type ValidatedEvent,
} from '../types'
import { deviceClassFromWidth, referrerTypeFrom } from './context'

const ENDPOINT = '/api/events'
const FLUSH_INTERVAL_MS = 5_000

export type AnalyticsTrackInput = {
  entityId: string | number
  entityType: AnalyticsEntityType
  eventType: AnalyticsEventType
  locale: AnalyticsLocale
  pagePath?: string
  slot?: string | null
  /** Callers that need a stable per-view key can supply one. */
  dedupeKey?: string
}

let queue: ValidatedEvent[] = []
let seen = new Set<string>()
let flushTimer: ReturnType<typeof setInterval> | null = null
let listenersAttached = false

const inBrowser = (): boolean => typeof window !== 'undefined' && typeof document !== 'undefined'

const currentPagePath = (): string => {
  if (!inBrowser()) return '/'

  const path = window.location.pathname

  return path.startsWith('/') ? path : `/${path}`
}

const onPageHide = (): void => {
  void flushAnalytics()
}

const onVisibilityChange = (): void => {
  if (document.visibilityState === 'hidden') void flushAnalytics()
}

function ensureFlusher(): void {
  if (!inBrowser() || flushTimer) return

  flushTimer = setInterval(() => {
    void flushAnalytics()
  }, FLUSH_INTERVAL_MS)

  if (!listenersAttached) {
    window.addEventListener('pagehide', onPageHide)
    document.addEventListener('visibilitychange', onVisibilityChange)
    listenersAttached = true
  }
}

/** Adds one event to the in-memory batch. Invalid calls are silently ignored. */
export function trackEvent(input: AnalyticsTrackInput): void {
  if (!inBrowser()) return

  const pagePath = input.pagePath ?? currentPagePath()
  const dedupeKey =
    input.dedupeKey ??
    `${input.eventType}:${input.entityType}:${input.entityId}:${pagePath}:${input.slot ?? ''}`

  if (seen.has(dedupeKey)) return
  seen.add(dedupeKey)

  const event: ValidatedEvent = {
    deviceClass: deviceClassFromWidth(window.innerWidth),
    entityId: String(input.entityId),
    entityType: input.entityType,
    eventType: input.eventType,
    locale: input.locale,
    occurredAt: new Date(),
    pagePath,
    referrerType: referrerTypeFrom(document.referrer, window.location.origin),
    slot: input.eventType.startsWith('ad_') ? input.slot ?? null : null,
    ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
  }

  queue.push(event)
  ensureFlusher()

  if (queue.length >= ANALYTICS_MAX_BATCH_SIZE) void flushAnalytics()
}

/**
 * Sends the current batch. `sendBeacon` is preferred because it survives page
 * unloads; keepalive `fetch` is the fallback for browsers that reject it.
 */
export async function flushAnalytics(): Promise<void> {
  if (!inBrowser() || queue.length === 0) return

  const batch = queue
  queue = []
  const body = JSON.stringify({ events: batch })

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      if (navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))) return
    }
  } catch {
    // Try the fetch fallback below.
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
    // Analytics must never break navigation or show errors to the visitor.
  }
}

export function trackAdView({
  adId,
  locale,
  slot,
}: {
  adId: string | number
  locale: AnalyticsLocale
  slot: string
}): void {
  trackEvent({
    dedupeKey: `ad-view:${adId}:${slot}:${currentPagePath()}`,
    entityId: adId,
    entityType: 'ad',
    eventType: 'ad_view',
    locale,
    slot,
  })
}

export function trackAdClick({
  adId,
  locale,
  slot,
}: {
  adId: string | number
  locale: AnalyticsLocale
  slot: string
}): void {
  trackEvent({
    entityId: adId,
    entityType: 'ad',
    eventType: 'ad_click',
    locale,
    slot,
  })
  // The link opens a new tab, so do not rely on a later timer or pagehide.
  void flushAnalytics()
}

export function trackArticleView({
  articleId,
  locale,
  pagePath,
}: {
  articleId: string | number
  locale: AnalyticsLocale
  pagePath?: string
}): void {
  trackEvent({
    dedupeKey: `article-view:${articleId}:${pagePath ?? currentPagePath()}`,
    entityId: articleId,
    entityType: 'article',
    eventType: 'article_view',
    locale,
    pagePath,
  })
}

/** Test-only: drops queued events, dedupe keys, timer and listeners. */
export function resetAnalyticsForTests(): void {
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
