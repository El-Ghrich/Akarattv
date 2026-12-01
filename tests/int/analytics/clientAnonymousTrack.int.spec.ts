import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const NOW = new Date('2026-11-30T12:00:00.000Z')
const UUID_ONE = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const UUID_TWO = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const originalSendBeacon = window.navigator.sendBeacon
const sendBeacon = vi.fn()
const fetchMock = vi.fn()
const randomUUID = vi.fn()
let reset: (() => void) | undefined

const loadTrack = async () => {
  vi.resetModules()
  const module = await import('@/features/analytics/client/anonymousTrack')
  reset = module.resetAnonymousAnalyticsForTests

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

const tracked = (): Record<string, unknown> => {
  const [, blob] = sendBeacon.mock.calls[0] as [string, Blob]
  const body = JSON.parse(blobText(blob)) as { events: Record<string, unknown>[] }

  return body.events[0] ?? {}
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false })
  vi.setSystemTime(NOW)
  window.history.replaceState({}, '', '/fr/articles/market?utm_source=newsletter')

  Object.defineProperty(window.navigator, 'sendBeacon', {
    configurable: true,
    value: sendBeacon,
    writable: true,
  })
  Object.defineProperty(window.navigator, 'globalPrivacyControl', {
    configurable: true,
    value: false,
    writable: true,
  })
  Object.defineProperty(document, 'visibilityState', {
    configurable: true,
    value: 'visible',
  })

  sendBeacon.mockReset()
  sendBeacon.mockReturnValue(true)
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  randomUUID.mockReset()
  randomUUID.mockReturnValueOnce(UUID_ONE).mockReturnValueOnce(UUID_TWO)

  vi.stubEnv('NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED', 'true')
  vi.stubGlobal('Blob', FakeBlob)
  vi.stubGlobal('crypto', { randomUUID })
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
  Object.defineProperty(window.navigator, 'globalPrivacyControl', {
    configurable: true,
    value: false,
    writable: true,
  })
  window.history.replaceState({}, '', '/')

  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('anonymous analytics client', () => {
  it('sends only the allow-listed fields to the anonymous endpoint', async () => {
    const { trackAnonymousArticleView, flushAnonymousAnalytics } = await loadTrack()

    trackAnonymousArticleView({ articleId: '12', locale: 'fr' })
    await flushAnonymousAnalytics()

    expect(sendBeacon).toHaveBeenCalledOnce()
    expect(sendBeacon.mock.calls[0]?.[0]).toBe('/api/anonymous-events')
    expect(Object.keys(tracked()).sort()).toEqual([
      'entityId',
      'entityType',
      'eventId',
      'eventType',
      'locale',
      'occurredAt',
      'slot',
    ])
    expect(tracked()).toEqual({
      entityId: '12',
      entityType: 'article',
      eventId: UUID_ONE,
      eventType: 'article_view',
      locale: 'fr',
      occurredAt: NOW.toISOString(),
      slot: null,
    })
  })

  it('uses a fresh random id per event and never stores an identifier', async () => {
    const setItem = vi.fn()
    vi.stubGlobal('localStorage', { setItem })
    const { trackAnonymousArticleView, flushAnonymousAnalytics } = await loadTrack()

    trackAnonymousArticleView({ articleId: '12', locale: 'fr' })
    trackAnonymousArticleView({ articleId: '13', locale: 'fr' })
    await flushAnonymousAnalytics()

    const [, blob] = sendBeacon.mock.calls[0] as [string, Blob]
    const events = (JSON.parse(blobText(blob)) as { events: Record<string, unknown>[] }).events

    expect(events.map((event) => event.eventId)).toEqual([UUID_ONE, UUID_TWO])
    expect(setItem).not.toHaveBeenCalled()
    expect(blobText(blob)).not.toContain('/fr/articles/market')
  })

  it('deduplicates repeated views in memory without persisting a key', async () => {
    const { trackAnonymousArticleView, flushAnonymousAnalytics } = await loadTrack()

    trackAnonymousArticleView({ articleId: '12', locale: 'fr' })
    trackAnonymousArticleView({ articleId: '12', locale: 'fr' })
    await flushAnonymousAnalytics()

    expect(sendBeacon).toHaveBeenCalledOnce()
    expect(randomUUID).toHaveBeenCalledOnce()
  })

  it('does not queue anything when the flag is disabled or GPC is set', async () => {
    vi.stubEnv('NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED', 'false')
    const disabled = await loadTrack()
    disabled.trackAnonymousArticleView({ articleId: '12', locale: 'fr' })
    await disabled.flushAnonymousAnalytics()
    expect(sendBeacon).not.toHaveBeenCalled()

    vi.stubEnv('NEXT_PUBLIC_ANONYMOUS_ANALYTICS_ENABLED', 'true')
    Object.defineProperty(window.navigator, 'globalPrivacyControl', {
      configurable: true,
      value: true,
      writable: true,
    })
    const gpc = await loadTrack()
    gpc.trackAnonymousArticleView({ articleId: '12', locale: 'fr' })
    await gpc.flushAnonymousAnalytics()
    expect(sendBeacon).not.toHaveBeenCalled()
  })
})
