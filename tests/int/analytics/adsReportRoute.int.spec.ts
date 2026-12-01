import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { auth, find, getPayload, readDailyAggregates } = vi.hoisted(() => ({
  auth: vi.fn(),
  find: vi.fn(),
  getPayload: vi.fn(),
  readDailyAggregates: vi.fn(),
}))

vi.mock('payload', () => ({ getPayload }))
vi.mock('@/payload.config', () => ({ default: {} }))
vi.mock('@/features/analytics/server/store', () => ({
  analyticsStore: { readDailyAggregates },
}))

import { GET } from '@/app/api/analytics/ads-report/route'

const adDoc = (overrides: Record<string, unknown> = {}) => ({
  id: 1,
  internalName: 'Ad One',
  identity: {
    advertiser: { id: 10, name: 'Acme' },
    slot: 'sidebar',
    status: 'active',
  },
  delivery: {
    destinationUrl: 'https://example.com',
    endDate: '2026-12-20T00:00:00.000Z',
    startDate: '2026-11-01T00:00:00.000Z',
    weight: 1,
  },
  ...overrides,
})

const reportRequest = (query = 'from=2026-11-29&to=2026-12-01&advertiser=10') =>
  new Request(`https://example.com/api/analytics/ads-report?${query}`)

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.setSystemTime(new Date('2026-12-02T10:00:00.000Z'))
  getPayload.mockResolvedValue({ auth, find })
  auth.mockResolvedValue({ user: { id: 1, roles: 'admin' } })
  find.mockResolvedValue({ docs: [adDoc()] })
  readDailyAggregates.mockResolvedValue([
    {
      day: '2026-11-29',
      entityType: 'ad',
      entityId: '1',
      eventType: 'ad_view',
      locale: 'fr',
      slot: 'sidebar',
      views: 10,
      clicks: 0,
      uniqueVisitors: 4,
    },
    {
      day: '2026-11-29',
      entityType: 'ad',
      entityId: '1',
      eventType: 'ad_click',
      locale: 'fr',
      slot: 'sidebar',
      views: 0,
      clicks: 2,
      uniqueVisitors: 2,
    },
  ])
})

afterEach(() => {
  vi.useRealTimers()
})

describe('GET /api/analytics/ads-report', () => {
  it('rejects editors and anonymous requests', async () => {
    auth.mockResolvedValue({ user: { id: 2, roles: 'editor' } })
    expect((await GET(reportRequest())).status).toBe(403)

    auth.mockResolvedValue({ user: null })
    expect((await GET(reportRequest())).status).toBe(403)
    expect(readDailyAggregates).not.toHaveBeenCalled()
  })

  it('rejects an invalid date range', async () => {
    const response = await GET(reportRequest('from=2026-12-05&to=2026-12-01&advertiser=10'))

    expect(response.status).toBe(400)
    expect(readDailyAggregates).not.toHaveBeenCalled()
  })

  it('returns an admin-only CSV attachment for one advertiser', async () => {
    const response = await GET(reportRequest())
    const body = await response.text()

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('text/csv; charset=utf-8')
    expect(response.headers.get('content-disposition')).toContain('attachment;')
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(body).toContain('Advertiser,Ad,Slot,Period,Views,Clicks,CTR')
    expect(body).toContain('Acme,Ad One,sidebar,2026-11-29 to 2026-12-01,10,2,20.00%')
    expect(body).toContain('Acme,TOTAL,,2026-11-29 to 2026-12-01,10,2,20.00%')
  })

  it('only exports ads belonging to the requested advertiser', async () => {
    find.mockResolvedValue({
      docs: [
        adDoc(),
        adDoc({
          id: 2,
          internalName: 'Other Ad',
          identity: { advertiser: { id: 20, name: 'Beta' }, slot: 'sidebar', status: 'active' },
        }),
      ],
    })

    const response = await GET(reportRequest('from=2026-11-29&to=2026-12-01&advertiser=20'))
    const body = await response.text()

    expect(body).toContain('Beta,Other Ad')
    expect(body).not.toContain('Acme,Ad One')
  })
})
