import { act, cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PUBLIC_AD, SLOT } from '../ads/delivery/fixtures'
import { AdDeliveryClient } from '@/features/ads/components/AdDelivery'
import { resetAdViewabilityForTests } from '@/features/analytics/client/viewability'
import {
  ConsentContext,
  type ConsentChoice,
} from '@/features/consent/components/ConsentProvider/context'

const { trackAdView, trackAdClick } = vi.hoisted(() => ({
  trackAdView: vi.fn(),
  trackAdClick: vi.fn(),
}))

vi.mock('@/features/analytics/client/track', () => ({ trackAdView, trackAdClick }))

const fetchMock = vi.fn()
const observe = vi.fn()
const disconnect = vi.fn()
let observerCallback: IntersectionObserverCallback | undefined
let observerOptions: IntersectionObserverInit | undefined

class FakeIntersectionObserver {
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    observerCallback = callback
    observerOptions = options
  }

  disconnect = disconnect
  observe = observe
  takeRecords = () => []
}

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })

const withConsent = (consent: ConsentChoice) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <ConsentContext.Provider
        value={{
          acceptAnalytics: vi.fn(),
          analyticsEnabled: true,
          closeSettings: vi.fn(),
          consent,
          isReady: true,
          openSettings: vi.fn(),
          rejectAnalytics: vi.fn(),
          settingsOpen: false,
        }}
      >
        {children}
      </ConsentContext.Provider>
    )
  }

const renderAd = async (consent: ConsentChoice = 'granted') => {
  vi.useRealTimers()

  const result = render(<AdDeliveryClient locale="fr" slot={SLOT} />, {
    wrapper: withConsent(consent),
  })
  const link = (await screen.findByRole('link')) as HTMLAnchorElement

  vi.useFakeTimers()

  return { ...result, link }
}

const emit = (intersectionRatio: number, isIntersecting = true) => {
  const target = observe.mock.calls.at(-1)?.[0] as Element | undefined

  act(() => {
    observerCallback?.(
      [{ isIntersecting, intersectionRatio, target } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
  })
}

const advance = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

beforeEach(() => {
  resetAdViewabilityForTests()

  trackAdView.mockReset()
  trackAdClick.mockReset()
  observe.mockReset()
  disconnect.mockReset()
  observerCallback = undefined
  observerOptions = undefined

  fetchMock.mockReset()
  fetchMock.mockImplementation(async () => jsonResponse({ ads: [PUBLIC_AD] }))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
})

afterEach(() => {
  cleanup()
  resetAdViewabilityForTests()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('ad viewability', () => {
  it('does not count a quick scroll past the ad', async () => {
    const { unmount } = await renderAd()

    expect(observerOptions?.threshold).toBe(0.5)
    expect(trackAdView).not.toHaveBeenCalled()

    emit(0.6)
    await advance(999)
    emit(0.05)
    await advance(2_000)

    expect(trackAdView).not.toHaveBeenCalled()
    unmount()
  })

  it('counts exactly one view after 50% visibility for one continuous second', async () => {
    const { unmount } = await renderAd()

    emit(0.49)
    await advance(1_100)
    expect(trackAdView).not.toHaveBeenCalled()

    emit(0.5)
    await advance(999)
    expect(trackAdView).not.toHaveBeenCalled()

    await advance(1)
    expect(trackAdView).toHaveBeenCalledOnce()
    expect(trackAdView).toHaveBeenCalledWith({ adId: PUBLIC_AD.id, locale: 'fr', slot: SLOT })
    expect(disconnect).toHaveBeenCalledOnce()

    emit(0.75)
    await advance(2_000)
    expect(trackAdView).toHaveBeenCalledOnce()
    unmount()
  })

  it('does not count the same ad again after it is remounted in the same page load', async () => {
    const first = await renderAd()

    emit(0.6)
    await advance(1_000)
    expect(trackAdView).toHaveBeenCalledOnce()

    first.unmount()
    await renderAd()

    emit(0.6)
    await advance(1_000)
    expect(trackAdView).toHaveBeenCalledOnce()
  })

  it('does not observe or count when analytics consent is denied', async () => {
    const { unmount } = await renderAd('denied')

    emit(0.75)
    await advance(1_000)

    expect(observe).not.toHaveBeenCalled()
    expect(trackAdView).not.toHaveBeenCalled()
    unmount()
  })
})

describe('ad click links', () => {
  it('points the sponsored link at the server redirect route instead of the destination', async () => {
    const { link, unmount } = await renderAd()

    expect(link.getAttribute('href')).toBe(
      `/api/ads/${PUBLIC_AD.id}/click?locale=fr&slot=${encodeURIComponent(SLOT)}`,
    )
    expect(link.rel).toContain('sponsored')
    expect(link.rel).toContain('noopener')
    expect(link.getAttribute('target')).toBe('_blank')
    expect(trackAdClick).not.toHaveBeenCalled()
    unmount()
  })
})
