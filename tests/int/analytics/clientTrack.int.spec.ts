import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const NOW = new Date('2026-11-30T12:00:00.000Z')
const originalSendBeacon = window.navigator.sendBeacon
const originalReferrer = document.referrer
const sendBeacon = vi.fn()
const fetchMock = vi.fn()

let reset: (() => void) | undefined

const loadTrack = async () => {
  vi.resetModules()
  const module = await import('@/features/analytics/client/track')
  reset = module.resetAnalyticsForTests

  return module
}

class FakeBlob {
  parts: string[]
  type: string

  constructor(parts: BlobPart[], options?: BlobPropertyBag) {
    this.parts = parts.map(String)
    this.type = options?.type ?? ''
  }
}

const blobText = (blob: Blob): string =>
  (blob as unknown as { parts: string[] }).parts.join('')

const event = (entityId: string) => ({
  entityId,
  entityType: 'article' as const,
  eventType: 'article_view' as const,
  locale: 'fr' as const,
})

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false })
  vi.setSystemTime(NOW)

  window.history.replaceState({}, '', '/fr/articles/market?utm_source=newsletter')
  window.innerWidth = 1280
  Object.defineProperty(window.navigator, 'sendBeacon', {
    configurable: true,
    value: sendBeacon,
    writable: true,
  })
  Object.defineProperty(document, 'referrer', {
    configurable: true,
    value: 'https://www.google.com/search?q=market',
  })
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: 'visible',
  })

  sendBeacon.mockReset()
  sendBeacon.mockReturnValue(true)
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  vi.stubGlobal('Blob', FakeBlob)
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  reset?.()
  reset = undefined

  Object.defineProperty(window.navigator, 'sendBeacon', {
    configurable: true,
    value: originalSendBeacon,
    writable: true,
  })
  Object.defineProperty(document, 'referrer', {
    configurable: true,
    value: originalReferrer,
  })
  window.history.replaceState({}, '', '/')

  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('client analytics queue', () => {
  it('flushes on a timer with classified browser fields only', async () => {
    const { trackEvent } = await loadTrack()

    trackEvent(event('12'))
    expect(sendBeacon).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(5_000)

    expect(sendBeacon).toHaveBeenCalledTimes(1)
    const [endpoint, blob] = sendBeacon.mock.calls[0] as [string, Blob]

    expect(endpoint).toBe('/api/events')
    expect(blob.type).toBe('application/json')
    expect(JSON.parse(await blobText(blob))).toEqual({
      events: [
        expect.objectContaining({
          deviceClass: 'desktop',
          entityId: '12',
          entityType: 'article',
          eventType: 'article_view',
          locale: 'fr',
          occurredAt: NOW.toISOString(),
          pagePath: '/fr/articles/market',
          referrerType: 'search',
          slot: null,
        }),
      ],
    })
  })

  it('flushes immediately when the batch reaches 50 events', async () => {
    const { trackEvent } = await loadTrack()

    for (let index = 0; index < 50; index += 1) {
      trackEvent({ ...event(String(index)), dedupeKey: `event-${index}` })
    }

    expect(sendBeacon).toHaveBeenCalledTimes(1)
    const [, blob] = sendBeacon.mock.calls[0] as [string, Blob]
    expect(JSON.parse(await blobText(blob)).events).toHaveLength(50)
  })

  it('dedupes repeated events in memory', async () => {
    const { trackArticleView, flushAnalytics } = await loadTrack()

    trackArticleView({ articleId: '12', locale: 'fr', pagePath: '/fr/articles/market' })
    trackArticleView({ articleId: '12', locale: 'fr', pagePath: '/fr/articles/market' })
    await flushAnalytics()

    expect(sendBeacon).toHaveBeenCalledTimes(1)
    const [, blob] = sendBeacon.mock.calls[0] as [string, Blob]
    expect(JSON.parse(await blobText(blob)).events).toHaveLength(1)
  })

  it('includes locale and classified referrer once per article', async () => {
    const { trackArticleView, flushAnalytics } = await loadTrack()

    trackArticleView({ articleId: '12', locale: 'fr', pagePath: '/fr/articles/market' })
    trackArticleView({ articleId: '12', locale: 'fr', pagePath: '/fr/articles/other' })
    await flushAnalytics()

    expect(sendBeacon).toHaveBeenCalledOnce()
    const [, blob] = sendBeacon.mock.calls[0] as [string, Blob]
    const parsed = JSON.parse(blobText(blob)) as { events: Array<Record<string, unknown>> }

    expect(parsed.events).toEqual([
      expect.objectContaining({
        entityId: '12',
        eventType: 'article_view',
        locale: 'fr',
        pagePath: '/fr/articles/market',
        referrerType: 'search',
      }),
    ])
  })

  it('falls back to keepalive fetch when sendBeacon refuses the payload', async () => {
    sendBeacon.mockReturnValue(false)
    const { trackEvent, flushAnalytics } = await loadTrack()

    trackEvent(event('12'))
    await flushAnalytics()

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/events',
      expect.objectContaining({
        body: expect.any(String),
        headers: { 'content-type': 'application/json' },
        keepalive: true,
        method: 'POST',
      }),
    )
    const body = fetchMock.mock.calls[0]?.[1]?.body as string
    expect(JSON.parse(body).events).toHaveLength(1)
  })

  it('falls back to fetch when sendBeacon throws', async () => {
    sendBeacon.mockImplementation(() => {
      throw new Error('sendBeacon blocked')
    })
    const { trackEvent, flushAnalytics } = await loadTrack()

    trackEvent(event('12'))
    await flushAnalytics()

    expect(fetchMock).toHaveBeenCalledOnce()
  })

  it('flushes on pagehide and when the page becomes hidden', async () => {
    const { trackEvent } = await loadTrack()

    trackEvent({ ...event('12'), dedupeKey: 'pagehide' })
    window.dispatchEvent(new Event('pagehide'))
    expect(sendBeacon).toHaveBeenCalledTimes(1)

    trackEvent({ ...event('13'), dedupeKey: 'hidden' })
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'hidden',
    })
    document.dispatchEvent(new Event('visibilitychange'))
    expect(sendBeacon).toHaveBeenCalledTimes(2)
  })
})
