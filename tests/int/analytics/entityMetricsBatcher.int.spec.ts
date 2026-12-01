import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ENTITY_METRICS_CACHE_MS,
  __resetEntityMetricsForTests,
  requestEntityMetric,
} from '@/features/analytics/client/entityMetrics'

const totals = {
  '1': { views: 120, clicks: 8 },
  '2': { views: 40, clicks: 2 },
  '7': { views: 900, clicks: 0 },
}

const mockFetch = () =>
  vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(String(input), 'https://example.com')
    const entityType = url.searchParams.get('entityType')
    const ids = url.searchParams.get('ids')?.split(',') ?? []
    const selected = Object.fromEntries(
      ids.filter((id) => totals[id as keyof typeof totals]).map((id) => [id, totals[id as keyof typeof totals]]),
    )

    return {
      json: async () => ({ totals: selected }),
      ok: true,
      status: 200,
    } as Response
  })

beforeEach(() => {
  vi.useFakeTimers()
  __resetEntityMetricsForTests()
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('requestEntityMetric', () => {
  it('batches every id requested in the same tick into one request', async () => {
    const fetchMock = mockFetch()
    vi.stubGlobal('fetch', fetchMock)

    const first = requestEntityMetric('ad', '1')
    const second = requestEntityMetric('ad', '2')

    await vi.runAllTimersAsync()

    await expect(first).resolves.toEqual({ views: 120, clicks: 8 })
    await expect(second).resolves.toEqual({ views: 40, clicks: 2 })
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('entityType=ad')
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('ids=1%2C2')
  })

  it('deduplicates repeated requests for the same id', async () => {
    const fetchMock = mockFetch()
    vi.stubGlobal('fetch', fetchMock)

    const first = requestEntityMetric('ad', '1')
    const second = requestEntityMetric('ad', '1')

    await vi.runAllTimersAsync()

    await expect(first).resolves.toEqual({ views: 120, clicks: 8 })
    await expect(second).resolves.toEqual({ views: 120, clicks: 8 })
    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('batches ads and articles separately', async () => {
    const fetchMock = mockFetch()
    vi.stubGlobal('fetch', fetchMock)

    const ad = requestEntityMetric('ad', '1')
    const article = requestEntityMetric('article', '7')

    await vi.runAllTimersAsync()

    await expect(ad).resolves.toEqual({ views: 120, clicks: 8 })
    await expect(article).resolves.toEqual({ views: 900, clicks: 0 })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('serves a cached value inside the TTL and refetches after it', async () => {
    const fetchMock = mockFetch()
    vi.stubGlobal('fetch', fetchMock)

    const first = requestEntityMetric('ad', '1')
    await vi.runAllTimersAsync()
    await first

    const cached = requestEntityMetric('ad', '1')
    await expect(cached).resolves.toEqual({ views: 120, clicks: 8 })
    expect(fetchMock).toHaveBeenCalledOnce()

    vi.advanceTimersByTime(ENTITY_METRICS_CACHE_MS)

    const refreshed = requestEntityMetric('ad', '1')
    await vi.runAllTimersAsync()
    await refreshed
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('returns null for ids missing from the response and for failed requests', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ json: async () => ({ totals: {} }), ok: true, status: 200 }) as Response),
    )

    const missing = requestEntityMetric('ad', '1')
    await vi.runAllTimersAsync()
    await expect(missing).resolves.toBeNull()

    __resetEntityMetricsForTests()

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, status: 500 }) as Response),
    )

    const failed = requestEntityMetric('ad', '1')
    await vi.runAllTimersAsync()
    await expect(failed).resolves.toBeNull()
  })
})
