import { beforeEach, describe, expect, it, vi } from 'vitest'

const { auth, getPayload, readDailyAggregates } = vi.hoisted(() => ({
  auth: vi.fn(),
  getPayload: vi.fn(),
  readDailyAggregates: vi.fn(),
}))

vi.mock('payload', () => ({ getPayload }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('@/features/analytics/server/store', () => ({
  analyticsStore: { readDailyAggregates },
}))

import { GET } from '@/app/api/analytics/entity-totals/route'

const totalsRequest = (query = 'entityType=ad&ids=1,2') =>
  new Request(`https://example.com/api/analytics/entity-totals?${query}`)

const aggregate = (overrides: Record<string, unknown> = {}) => ({
  day: '2026-11-29',
  entityType: 'ad',
  entityId: '1',
  eventType: 'ad_view',
  locale: 'fr',
  slot: 'sidebar',
  views: 10,
  clicks: 0,
  uniqueVisitors: 4,
  ...overrides,
})

beforeEach(() => {
  vi.clearAllMocks()
  getPayload.mockResolvedValue({ auth })
  auth.mockResolvedValue({ user: { id: 2, roles: 'editor' } })
  readDailyAggregates.mockResolvedValue([
    aggregate({ day: '2026-11-28', views: 7 }),
    aggregate({ day: '2026-11-29', views: 10, uniqueVisitors: 4 }),
    aggregate({
      day: '2026-11-29',
      eventType: 'ad_click',
      views: 0,
      clicks: 3,
      uniqueVisitors: 2,
    }),
    aggregate({ entityId: '2', views: 40 }),
    aggregate({
      day: '2026-11-29',
      entityId: '2',
      eventType: 'ad_click',
      views: 0,
      clicks: 1,
      uniqueVisitors: 1,
    }),
    aggregate({ day: '2026-11-29', views: 5, source: 'anonymous', uniqueVisitors: 0 }),
    aggregate({
      day: '2026-11-29',
      entityId: '2',
      eventType: 'ad_click',
      clicks: 2,
      views: 0,
      source: 'anonymous',
      uniqueVisitors: 0,
    }),
  ])
})

describe('GET /api/analytics/entity-totals', () => {
  it('allows editors and anonymous readers to see list indicators only when signed in', async () => {
    expect((await GET(totalsRequest())).status).toBe(200)

    auth.mockResolvedValue({ user: null })
    expect((await GET(totalsRequest())).status).toBe(403)
  })

  it('returns lifetime views and clicks for the requested ids', async () => {
    const response = await GET(totalsRequest())
    const body = (await response.json()) as {
      totals: Record<
        string,
        {
          anonymousClicks: number
          anonymousViews: number
          clicks: number
          consentedClicks: number
          consentedViews: number
          views: number
        }
      >
    }

    expect(body).toEqual({
      totals: {
        '1': {
          anonymousClicks: 0,
          anonymousViews: 5,
          clicks: 3,
          consentedClicks: 3,
          consentedViews: 17,
          views: 22,
        },
        '2': {
          anonymousClicks: 2,
          anonymousViews: 0,
          clicks: 3,
          consentedClicks: 1,
          consentedViews: 40,
          views: 40,
        },
      },
    })
    expect(readDailyAggregates).toHaveBeenCalledWith(
      expect.objectContaining({ entityIds: ['1', '2'], entityType: 'ad' }),
    )
  })

  it('rejects unknown entity types and empty id lists', async () => {
    expect((await GET(totalsRequest('entityType=category&ids=1'))).status).toBe(400)
    expect((await GET(totalsRequest('entityType=ad&ids='))).status).toBe(400)
    expect(readDailyAggregates).not.toHaveBeenCalled()
  })

  it('sets a private no-store cache header', async () => {
    const response = await GET(totalsRequest())

    expect(response.headers.get('cache-control')).toBe('private, no-store')
  })
})
