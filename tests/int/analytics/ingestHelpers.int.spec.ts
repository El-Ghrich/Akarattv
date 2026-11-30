import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { isBotUserAgent } from '@/features/analytics/server/botFilter'
import {
  countryFromHeaders,
  getClientIP,
  ipRateLimitHash,
  visitorHash,
} from '@/features/analytics/server/identity'
import { parseEventBatch } from '@/features/analytics/server/validate'
import { ANALYTICS_MAX_BATCH_SIZE } from '@/features/analytics/types'

const NOW = new Date('2026-11-30T12:00:00.000Z')

const event = {
  deviceClass: 'desktop',
  entityId: '374',
  entityType: 'ad',
  eventType: 'ad_view',
  locale: 'fr',
  occurredAt: NOW.toISOString(),
  pagePath: '/fr/articles/market?utm_source=newsletter',
  referrerType: 'search',
  slot: 'top-banner',
}

beforeEach(() => {
  vi.stubEnv('ANALYTICS_EVENT_SECRET', 'test-analytics-secret')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('bot filtering', () => {
  it('drops empty and automation user agents', () => {
    expect(isBotUserAgent(null)).toBe(true)
    expect(isBotUserAgent('')).toBe(true)
    expect(isBotUserAgent('Googlebot/2.1')).toBe(true)
    expect(isBotUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe(false)
  })
})

describe('anonymous identity', () => {
  it('uses the first forwarded IP and hashes it for rate limiting', () => {
    const headers = new Headers({
      'x-forwarded-for': '203.0.113.7, 10.0.0.1',
      'x-real-ip': '198.51.100.9',
    })

    expect(getClientIP(headers)).toBe('203.0.113.7')
    expect(ipRateLimitHash('203.0.113.7')).toBe(ipRateLimitHash('203.0.113.7'))
    expect(ipRateLimitHash('203.0.113.7')).not.toBe(ipRateLimitHash('203.0.113.8'))
    expect(ipRateLimitHash('203.0.113.7')).not.toContain('203.0.113.7')
  })

  it('keeps the visitor hash stable within a day and rotates it the next day', () => {
    const ip = '203.0.113.7'
    const userAgent = 'Mozilla/5.0'
    const nextDay = new Date(NOW.getTime() + 24 * 60 * 60 * 1000)
    const hash = visitorHash(ip, userAgent, NOW)

    expect(hash).toBe(visitorHash(ip, userAgent, new Date(NOW.getTime() + 60_000)))
    expect(hash).not.toBe(visitorHash(ip, userAgent, nextDay))
    expect(hash).toMatch(/^[a-f0-9]{32}$/)
    expect(hash).not.toContain(ip)
    expect(hash).not.toContain(userAgent)
  })

  it('reads country from Vercel, Cloudflare or a generic header', () => {
    expect(
      countryFromHeaders(new Headers({ 'x-vercel-ip-country': 'fr', 'cf-ipcountry': 'US' })),
    ).toBe('FR')
    expect(countryFromHeaders(new Headers({ 'cf-ipcountry': 'ca' }))).toBe('CA')
    expect(countryFromHeaders(new Headers({ 'x-country-code': 'MA' }))).toBe('MA')
    expect(countryFromHeaders(new Headers())).toBe('XX')
    expect(countryFromHeaders(new Headers({ 'cf-ipcountry': 'nonsense' }))).toBe('XX')
  })
})

describe('event batch validation', () => {
  it('accepts valid events and strips the query from page paths', () => {
    const result = parseEventBatch({ events: [event] }, NOW)

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.events).toHaveLength(1)
    expect(result.events[0]).toMatchObject({
      eventType: 'ad_view',
      pagePath: '/fr/articles/market',
      slot: 'top-banner',
    })
  })

  it('drops invalid individual events but keeps valid ones', () => {
    const result = parseEventBatch(
      {
        events: [
          event,
          { ...event, eventType: 'unknown' },
          { ...event, occurredAt: '2020-01-01T00:00:00.000Z' },
          { ...event, slot: undefined },
          { ...event, pagePath: '/fr/articles/market?preview=1' },
        ],
      },
      NOW,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.events).toEqual([expect.objectContaining({ eventType: 'ad_view' })])
  })

  it('rejects an oversized batch', () => {
    expect(
      parseEventBatch({ events: Array.from({ length: ANALYTICS_MAX_BATCH_SIZE + 1 }, () => event) }, NOW),
    ).toEqual({ ok: false, reason: 'invalid' })
  })

  it('normalizes article events without a slot', () => {
    const result = parseEventBatch(
      {
        events: [
          {
            ...event,
            entityType: 'article',
            eventType: 'article_view',
            slot: 'top-banner',
          },
        ],
      },
      NOW,
    )

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.events[0]?.slot).toBeNull()
  })
})
