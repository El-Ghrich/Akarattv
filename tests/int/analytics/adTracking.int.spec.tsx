import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PUBLIC_AD, SLOT } from '../ads/delivery/fixtures'
import { AdDeliveryClient } from '@/features/ads/components/AdDelivery'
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

class FakeIntersectionObserver {
  constructor(callback: IntersectionObserverCallback) {
    observerCallback = callback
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

const intersect = () => {
  act(() => {
    observerCallback?.(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    )
  })
}

beforeEach(() => {
  trackAdView.mockReset()
  trackAdClick.mockReset()
  observe.mockReset()
  disconnect.mockReset()
  observerCallback = undefined

  fetchMock.mockReset()
  fetchMock.mockResolvedValue(jsonResponse({ ads: [PUBLIC_AD] }))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('ad analytics emitters', () => {
  it('tracks a view only when the creative becomes visible, and tracks clicks', async () => {
    render(<AdDeliveryClient locale="fr" slot={SLOT} />, { wrapper: withConsent('granted') })
    const link = await screen.findByRole('link')

    expect(observe).toHaveBeenCalledOnce()
    expect(trackAdView).not.toHaveBeenCalled()

    intersect()

    expect(trackAdView).toHaveBeenCalledWith({ adId: PUBLIC_AD.id, locale: 'fr', slot: SLOT })
    expect(disconnect).toHaveBeenCalledOnce()

    fireEvent.click(link)

    expect(trackAdClick).toHaveBeenCalledWith({ adId: PUBLIC_AD.id, locale: 'fr', slot: SLOT })
    expect(link.getAttribute('target')).toBe('_blank')
  })

  it('does not track views or clicks when analytics consent is denied', async () => {
    render(<AdDeliveryClient locale="ar" slot={SLOT} />, { wrapper: withConsent('denied') })
    const link = await screen.findByRole('link')

    intersect()
    fireEvent.click(link)

    expect(trackAdView).not.toHaveBeenCalled()
    expect(trackAdClick).not.toHaveBeenCalled()
    expect(observe).not.toHaveBeenCalled()
  })
})
