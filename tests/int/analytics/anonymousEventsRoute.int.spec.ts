import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { getPayload, analyticsStore, auth, find } = vi.hoisted(() => ({
  getPayload: vi.fn(),
  analyticsStore: {
    consumeRateLimit: vi.fn(),
    writeAnonymousEvents: vi.fn(),
  },
  auth: vi.fn(),
  find: vi.fn(),
}))

vi.mock('payload', () => ({ getPayload }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('@/features/analytics/server/store', () => ({ analyticsStore }))

import { POST } from '@/app/api/anonymous-events/route'

const NOW = new Date('2026-11-30T12:00:00.000Z')
const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
const EVENT_ID = '11111111-1111-4111-8111-111111111111'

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

const articleEvent = {
  entityId: '12',
  entityType: 'article',
  eventId: EVENT_ID,
  eventType: 'article_view',
  locale: 'fr',
  occurredAt: NOW.toISOString(),
}

const adEvent = {
  entityId: '374',
  entityType: 'ad',
  eventId: '22222222-2222-4222-8222-222222222222',
  eventType: 'ad_view',
  locale: 'fr',
  occurredAt: NOW.toISOString(),
  slot: 'article-end',
}

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request('https://example.com/api/anonymous-events', {
      body: JSON.stringify(body),
      headers: {
        'content-type': 'application/json',
        'user-agent': BROWSER_UA,
        ...headers,
      },
      method: 'POST',
    }),
  )

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ shouldAdvanceTime: false })
  vi.setSystemTime(NOW)
  vi.stubEnv('NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED', 'true')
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
  analyticsStore.writeAnonymousEvents.mockImplementation(async (rows: unknown[]) => rows.length)
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('POST /api/anonymous-events', () => {
  it('writes only the minimal event fields and returns an empty 204', async () => {
    const response = await send(
      { events: [articleEvent, adEvent] },
      {
        cookie: 'akarat-consent=denied',
        origin: 'https://example.com',
        referer: 'https://www.google.com/search?q=market',
        'x-forwarded-for': '203.0.113.7, 10.0.0.1',
        'x-vercel-ip-country': 'FR',
      },
    )

    expect(response.status).toBe(204)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.text()).toBe('')
    expect(analyticsStore.writeAnonymousEvents).toHaveBeenCalledOnce()

    const rows = analyticsStore.writeAnonymousEvents.mock.calls[0]?.[0] as Array<
      Record<string, unknown>
    >
    expect(rows).toHaveLength(2)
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
      entityId: '12',
      entityType: 'article',
      eventId: EVENT_ID,
      eventType: 'article_view',
      locale: 'fr',
      slot: null,
    })
    expect(rows[1]).toMatchObject({ entityId: '374', slot: 'article-end' })
    expect(JSON.stringify(rows)).not.toContain('203.0.113.7')
    expect(JSON.stringify(rows)).not.toContain(BROWSER_UA)
    expect(JSON.stringify(rows)).not.toContain('google.com')
    expect(JSON.stringify(rows)).not.toContain('FR')
  }, 30_000)

  it('drops every event when Sec-GPC is set', async () => {
    const response = await send({ events: [articleEvent] }, { 'sec-gpc': '1' })

    expect(response.status).toBe(204)
    expect(getPayload).not.toHaveBeenCalled()
    expect(analyticsStore.consumeRateLimit).not.toHaveBeenCalled()
    expect(analyticsStore.writeAnonymousEvents).not.toHaveBeenCalled()
  })

  it('does nothing when the build-time anonymous flag is disabled', async () => {
    vi.stubEnv('NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED', 'false')

    const response = await send({ events: [articleEvent] })

    expect(response.status).toBe(204)
    expect(getPayload).not.toHaveBeenCalled()
    expect(analyticsStore.writeAnonymousEvents).not.toHaveBeenCalled()
  })

  it('drops bots, cross-origin beacons and rate-limited batches', async () => {
    expect((await send({ events: [articleEvent] }, { 'user-agent': 'Googlebot/2.1' })).status).toBe(
      204,
    )
    expect(getPayload).not.toHaveBeenCalled()

    await send({ events: [articleEvent] }, { origin: 'https://evil.example' })
    expect(analyticsStore.writeAnonymousEvents).not.toHaveBeenCalled()

    analyticsStore.consumeRateLimit.mockResolvedValue(false)
    await send({ events: [articleEvent] })
    expect(analyticsStore.writeAnonymousEvents).not.toHaveBeenCalled()
  })

  it('does not exclude internal users, but still drops identity-bearing fields', async () => {
    auth.mockResolvedValue({ user: { id: 1, roles: 'admin' } })
    await send({ events: [articleEvent] })
    expect(analyticsStore.writeAnonymousEvents).toHaveBeenCalledOnce()

    vi.clearAllMocks()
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
    analyticsStore.writeAnonymousEvents.mockResolvedValue(0)

    await send({
      events: [
        { ...articleEvent, eventId: '33333333-3333-4333-8333-333333333333', visitorHash: 'a' },
        { ...articleEvent, eventId: '44444444-4444-4444-8444-444444444444', pagePath: '/fr' },
      ],
    })

    expect(analyticsStore.writeAnonymousEvents).not.toHaveBeenCalled()
  })

  it('drops draft articles but keeps valid ads', async () => {
    find.mockImplementation(async ({ collection }: { collection: string }) => ({
      docs: collection === 'ads' ? [{ id: 374 }] : [],
    }))

    await send({ events: [articleEvent, adEvent] })

    const rows = analyticsStore.writeAnonymousEvents.mock.calls[0]?.[0] as Array<
      Record<string, unknown>
    >
    expect(rows).toHaveLength(1)
    expect(rows[0]?.entityType).toBe('ad')
  })

  it('still returns 204 when storage fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    analyticsStore.writeAnonymousEvents.mockRejectedValue(new Error('Neon unavailable'))

    const response = await send({ events: [articleEvent] })

    expect(response.status).toBe(204)
    expect(await response.text()).toBe('')
    expect(errorSpy).toHaveBeenCalled()
  })
})
