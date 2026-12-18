import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { getPayload, analyticsStore, auth, find } = vi.hoisted(() => ({
  getPayload: vi.fn(),
  analyticsStore: {
    consumeRateLimit: vi.fn(),
    writeEvents: vi.fn(),
  },
  auth: vi.fn(),
  find: vi.fn(),
}))

vi.mock('payload', () => ({ getPayload }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('@/features/analytics/server/store', () => ({ analyticsStore }))

import { POST } from '@/app/api/events/route'

const NOW = new Date('2026-11-30T12:00:00.000Z')
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'

const idsIn = (where: unknown): unknown[] => {
  if (!where || typeof where !== 'object') return []

  const record = where as Record<string, unknown>
  const id = record.id
  if (id && typeof id === 'object' && Array.isArray((id as { in?: unknown }).in)) {
    return (id as { in: unknown[] }).in
  }

  const and = Array.isArray(record.and) ? record.and : []
  for (const clause of and) {
    const ids = idsIn(clause)
    if (ids.length) return ids
  }

  return []
}

const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request('https://example.com/api/events', {
    body: JSON.stringify(body),
    headers: {
      'content-type': 'application/json',
      'user-agent': BROWSER_UA,
      ...headers,
    },
    method: 'POST',
  })

const send = (body: unknown, headers: Record<string, string> = {}) => POST(post(body, headers))

const adEvent = {
  deviceClass: 'desktop',
  entityId: '374',
  entityType: 'ad',
  eventType: 'ad_view',
  locale: 'fr',
  occurredAt: NOW.toISOString(),
  pagePath: '/fr/articles/market?utm_source=newsletter',
  referrerType: 'search',
  slot: 'article-end',
}

const articleEvent = {
  deviceClass: 'mobile',
  entityId: '12',
  entityType: 'article',
  eventType: 'article_view',
  locale: 'ar',
  occurredAt: NOW.toISOString(),
  pagePath: '/ar/articles/market',
  referrerType: 'direct',
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ shouldAdvanceTime: false })
  vi.setSystemTime(NOW)
  vi.stubEnv('ANALYTICS_EVENT_SECRET', 'test-analytics-secret')

  auth.mockResolvedValue({ user: null })
  getPayload.mockResolvedValue({ auth, find })
  find.mockImplementation(async ({ collection }: { collection: string }) => ({
    docs: idsIn(
      collection === 'ads'
        ? { id: { in: [374] } }
        : { and: [{ id: { in: [12] } }, { _status: { equals: 'published' } }] },
    ).map((id) => ({ id: Number(id) })),
  }))
  analyticsStore.consumeRateLimit.mockResolvedValue(true)
  analyticsStore.writeEvents.mockImplementation(async (rows: unknown[]) => rows.length)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('POST /api/events', () => {
  it('writes a valid batch and returns an empty 204', async () => {
    const response = await send(
      { events: [adEvent, articleEvent] },
      {
        'x-forwarded-for': '203.0.113.7, 10.0.0.1',
        'x-vercel-ip-country': 'FR',
        origin: 'https://example.com',
      },
    )

    expect(response.status).toBe(204)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.text()).toBe('')
    expect(analyticsStore.consumeRateLimit).toHaveBeenCalledOnce()
    expect(analyticsStore.writeEvents).toHaveBeenCalledOnce()
    expect(analyticsStore.consumeRateLimit.mock.calls[0]?.[0]).toMatchObject({
      blockMs: 900_000,
      limit: 200,
      windowMs: 300_000,
    })

    const rows = analyticsStore.writeEvents.mock.calls[0]?.[0] as Array<Record<string, unknown>>
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({
      entityId: '374',
      eventCountry: 'FR',
      eventType: 'ad_view',
      pagePath: '/fr/articles/market',
      slot: 'article-end',
    })
    expect(rows[0]?.visitorHash).toMatch(/^[a-f0-9]{32}$/)
    expect(JSON.stringify(rows)).not.toContain('203.0.113.7')
    expect(JSON.stringify(rows)).not.toContain(BROWSER_UA)
    expect(rows[0]).not.toHaveProperty('ip')
    expect(rows[0]).not.toHaveProperty('userAgent')
    expect(rows[1]).toMatchObject({
      entityId: '12',
      eventType: 'article_view',
      pagePath: '/ar/articles/market',
      slot: null,
    })
  })

  it('drops bots before Payload or storage work', async () => {
    const response = await send({ events: [adEvent] }, { 'user-agent': 'Googlebot/2.1' })

    expect(response.status).toBe(204)
    expect(getPayload).not.toHaveBeenCalled()
    expect(analyticsStore.consumeRateLimit).not.toHaveBeenCalled()
  })

  it('drops cross-origin beacons', async () => {
    const response = await send({ events: [adEvent] }, { origin: 'https://evil.example' })

    expect(response.status).toBe(204)
    expect(getPayload).not.toHaveBeenCalled()
    expect(analyticsStore.writeEvents).not.toHaveBeenCalled()
  })

  it('drops rate-limited batches', async () => {
    analyticsStore.consumeRateLimit.mockResolvedValue(false)

    const response = await send({ events: [adEvent] })

    expect(response.status).toBe(204)
    expect(analyticsStore.writeEvents).not.toHaveBeenCalled()
  })

  it('does not exclude logged-in admins (admin/editor filter removed to reduce DB load)', async () => {
    auth.mockResolvedValue({ user: { id: 1, roles: 'admin' } })

    const response = await send({ events: [adEvent] })

    expect(response.status).toBe(204)
    expect(analyticsStore.writeEvents).toHaveBeenCalledOnce()
  })

  it('drops draft articles but keeps valid ads', async () => {
    find.mockImplementation(async ({ collection }: { collection: string }) => ({
      docs: collection === 'ads' ? [{ id: 374 }] : [],
    }))

    const response = await send({ events: [adEvent, articleEvent] })

    expect(response.status).toBe(204)
    const rows = analyticsStore.writeEvents.mock.calls[0]?.[0] as Array<Record<string, unknown>>
    expect(rows).toHaveLength(1)
    expect(rows[0]?.entityType).toBe('ad')
  })

  it('drops preview traffic before rate limiting', async () => {
    const response = await send({
      events: [{ ...adEvent, pagePath: '/fr/articles/market?preview=1' }],
    })

    expect(response.status).toBe(204)
    expect(analyticsStore.consumeRateLimit).not.toHaveBeenCalled()
    expect(analyticsStore.writeEvents).not.toHaveBeenCalled()
  })

  it('drops oversized batches', async () => {
    const response = await send({
      events: Array.from({ length: 51 }, () => adEvent),
    })

    expect(response.status).toBe(204)
    expect(analyticsStore.consumeRateLimit).not.toHaveBeenCalled()
  })

  it('caps the request body by actual byte size', async () => {
    const response = await send({
      events: [adEvent],
      padding: 'x'.repeat(70 * 1024),
    })

    expect(response.status).toBe(204)
    expect(getPayload).not.toHaveBeenCalled()
    expect(analyticsStore.consumeRateLimit).not.toHaveBeenCalled()
  })

  it('ignores invalid JSON', async () => {
    const response = await POST(
      new Request('https://example.com/api/events', {
        body: '{',
        headers: { 'content-type': 'application/json', 'user-agent': BROWSER_UA },
        method: 'POST',
      }),
    )

    expect(response.status).toBe(204)
    expect(getPayload).not.toHaveBeenCalled()
  })

  it('still returns 204 when storage fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    analyticsStore.writeEvents.mockRejectedValue(new Error('Neon unavailable'))

    const response = await send({ events: [adEvent] })

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
  })

  it('ignores non-JSON requests', async () => {
    const response = new Request('https://example.com/api/events', {
      body: 'ad_view',
      headers: { 'content-type': 'text/plain', 'user-agent': BROWSER_UA },
      method: 'POST',
    })

    expect((await POST(response)).status).toBe(204)
    expect(getPayload).not.toHaveBeenCalled()
  })
})
