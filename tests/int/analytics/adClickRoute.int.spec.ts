import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PUBLIC_AD, SLOT } from '../ads/delivery/fixtures'

const { getEligibleAds, analyticsStore } = vi.hoisted(() => ({
  getEligibleAds: vi.fn(),
  analyticsStore: {
    claimClick: vi.fn(),
    writeEvents: vi.fn(),
    writeAnonymousEvents: vi.fn(),
  },
}))

vi.mock('@/features/ads/lib/adDelivery', () => ({ getEligibleAds }))
vi.mock('@/features/analytics/server/store', () => ({ analyticsStore }))

import { GET } from '@/app/api/ads/[id]/click/route'

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
const CONSENT_COOKIE = 'akarat-consent=granted'

const query = (overrides: Record<string, string> = {}) =>
  new URLSearchParams({ locale: 'fr', slot: SLOT, ...overrides }).toString()

const clickRequest = (
  id = '42',
  searchParams = query(),
  headers: Record<string, string> = {},
) =>
  new Request(`https://example.com/api/ads/${id}/click?${searchParams}`, {
    headers: {
      'user-agent': BROWSER_UA,
      cookie: CONSENT_COOKIE,
      referer: 'https://example.com/fr/articles/market?utm_source=newsletter',
      'x-forwarded-for': '203.0.113.7, 10.0.0.1',
      'x-vercel-ip-country': 'FR',
      ...headers,
    },
  })

const click = (id = '42', searchParams = query(), headers: Record<string, string> = {}) =>
  GET(clickRequest(id, searchParams, headers), { params: Promise.resolve({ id }) })

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubEnv('NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED', 'false')
  vi.stubEnv('ANALYTICS_EVENT_SECRET', 'test-analytics-secret')

  getEligibleAds.mockResolvedValue([PUBLIC_AD])
  analyticsStore.claimClick.mockResolvedValue(true)
  analyticsStore.writeEvents.mockImplementation(async (rows: unknown[]) => rows.length)
  analyticsStore.writeAnonymousEvents.mockImplementation(async (rows: unknown[]) => rows.length)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('GET /api/ads/[id]/click', () => {
  it('redirects to the ad record destination and logs one click with ad id and slot', async () => {
    const response = await click('42', query({ page: '/fr/articles/market?utm=x' }))

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PUBLIC_AD.link)
    expect(response.headers.get('cache-control')).toBe('no-store')

    expect(getEligibleAds).toHaveBeenCalledWith(
      expect.objectContaining({ locale: 'fr', slot: SLOT }),
    )
    expect(analyticsStore.claimClick).toHaveBeenCalledOnce()
    expect(analyticsStore.claimClick.mock.calls[0]?.[0]).toMatchObject({
      dedupeMs: 5_000,
      entityId: '42',
      slot: SLOT,
    })

    const rows = analyticsStore.writeEvents.mock.calls[0]?.[0] as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({
      deviceClass: 'desktop',
      entityId: '42',
      entityType: 'ad',
      eventCountry: 'FR',
      eventType: 'ad_click',
      locale: 'fr',
      pagePath: '/fr/articles/market',
      slot: SLOT,
    })
    expect(String(rows[0]?.visitorHash)).toMatch(/^[a-f0-9]{32}$/)
    expect(JSON.stringify(rows)).not.toContain('203.0.113.7')
    expect(JSON.stringify(rows)).not.toContain(BROWSER_UA)
  })

  it('ignores destination parameters and keeps the record destination', async () => {
    const response = await click(
      '42',
      query({
        url: 'https://evil.example/steal',
        destination: 'https://evil.example/steal',
        redirect: 'https://evil.example/steal',
      }),
    )

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PUBLIC_AD.link)
    expect(JSON.stringify(analyticsStore.writeEvents.mock.calls[0]?.[0] ?? [])).not.toContain(
      'evil',
    )
  })

  it('does not write a duplicate click when the dedupe claim is rejected', async () => {
    analyticsStore.claimClick.mockResolvedValue(false)

    const response = await click()

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PUBLIC_AD.link)
    expect(analyticsStore.writeEvents).not.toHaveBeenCalled()
  })

  it('does not log a click without consent when anonymous measurement is disabled', async () => {
    const response = await click('42', query(), { cookie: 'akarat-consent=denied' })

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PUBLIC_AD.link)
    expect(analyticsStore.claimClick).not.toHaveBeenCalled()
    expect(analyticsStore.writeEvents).not.toHaveBeenCalled()
    expect(analyticsStore.writeAnonymousEvents).not.toHaveBeenCalled()
  })

  it('logs one minimal anonymous click for denied consent when the flag is enabled', async () => {
    vi.stubEnv('NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED', 'true')

    const response = await click('42', query(), {
      cookie: 'akarat-consent=denied',
      'x-forwarded-for': '203.0.113.7',
    })

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PUBLIC_AD.link)
    expect(analyticsStore.claimClick).not.toHaveBeenCalled()

    const rows = analyticsStore.writeAnonymousEvents.mock.calls[0]?.[0] as Array<
      Record<string, unknown>
    >
    expect(rows).toHaveLength(1)
    expect(Object.keys(rows[0] ?? {}).sort()).toEqual([
      'entityId',
      'entityType',
      'eventId',
      'eventType',
      'locale',
      'occurredAt',
      'slot',
    ])
    expect(rows[0]).toMatchObject({
      entityId: '42',
      entityType: 'ad',
      eventType: 'ad_click',
      locale: 'fr',
      slot: SLOT,
    })
    expect(String(rows[0]?.eventId)).toMatch(/^[0-9a-f-]{36}$/i)
    expect(JSON.stringify(rows)).not.toContain('203.0.113.7')
    expect(JSON.stringify(rows)).not.toContain(BROWSER_UA)
    expect(JSON.stringify(rows)).not.toContain('/fr/articles/market')
  })

  it('does not log an anonymous click when Sec-GPC is set', async () => {
    vi.stubEnv('NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED', 'true')

    const response = await click('42', query(), {
      cookie: 'akarat-consent=denied',
      'sec-gpc': '1',
    })

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PUBLIC_AD.link)
    expect(analyticsStore.claimClick).not.toHaveBeenCalled()
    expect(analyticsStore.writeAnonymousEvents).not.toHaveBeenCalled()
  })

  it('does not redirect or log when the ad id is invalid', async () => {
    const response = await click('not-a-number')

    expect(response.status).toBe(404)
    expect(response.headers.get('location')).toBeNull()
    expect(getEligibleAds).not.toHaveBeenCalled()
    expect(analyticsStore.claimClick).not.toHaveBeenCalled()
  })

  it('does not redirect or log for an unknown slot', async () => {
    const response = await click('42', query({ slot: 'not-a-slot' }))

    expect(response.status).toBe(404)
    expect(getEligibleAds).not.toHaveBeenCalled()
    expect(analyticsStore.claimClick).not.toHaveBeenCalled()
  })

  it('does not redirect or log when the ad is not currently eligible', async () => {
    getEligibleAds.mockResolvedValue([])

    const response = await click()

    expect(response.status).toBe(404)
    expect(response.headers.get('location')).toBeNull()
    expect(analyticsStore.claimClick).not.toHaveBeenCalled()
    expect(analyticsStore.writeEvents).not.toHaveBeenCalled()
  })

  it('still redirects when analytics storage fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    analyticsStore.writeEvents.mockRejectedValue(new Error('Neon unavailable'))

    const response = await click()

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(PUBLIC_AD.link)
    expect(errorSpy).toHaveBeenCalled()
  })
})
