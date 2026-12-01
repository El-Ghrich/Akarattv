import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PUBLIC_AD, SLOT } from './fixtures'
import { AdDeliveryClient } from '@/features/ads/components/AdDelivery'
import { buildAdClickUrl } from '@/features/ads/lib/adClickRequest'

const fetchMock = vi.fn()

const jsonResponse = (body: unknown, init?: ResponseInit) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  })

const stateOf = (container: HTMLElement): string | null =>
  container.querySelector('[data-ad-state]')?.getAttribute('data-ad-state') ?? null

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('client-side ad delivery', () => {
  it('does not fetch during server render and keeps the reserved space', () => {
    const arabic = renderToStaticMarkup(<AdDeliveryClient locale="ar" slot={SLOT} />)
    const french = renderToStaticMarkup(<AdDeliveryClient locale="fr" slot={SLOT} />)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(arabic).toContain('data-ad-state="loading"')
    expect(arabic).toContain('dir="rtl"')
    expect(arabic).not.toContain('<img')
    expect(arabic).not.toContain('<a ')
    expect(french).toContain('dir="ltr"')
  })

  it('fetches once after mount with the slot, locale and category in the URL', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ads: [] }))

    render(<AdDeliveryClient category="santé publique" locale="fr" slot={SLOT} />)

    await waitFor(() => expect(stateOf(document.body)).toBe('empty'))
    expect(fetchMock).toHaveBeenCalledTimes(1)

    const url = new URL(String(fetchMock.mock.calls[0]?.[0]), 'https://example.com')

    expect(url.pathname).toBe('/api/ads')
    expect(url.searchParams.get('slot')).toBe(SLOT)
    expect(url.searchParams.get('locale')).toBe('fr')
    expect(url.searchParams.get('category')).toBe('santé publique')
  })

  it('renders the label, responsive creative and sponsored link', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ads: [PUBLIC_AD] }))

    const { container } = render(<AdDeliveryClient locale="ar" slot={SLOT} />)
    const link = await screen.findByRole('link')

    expect(stateOf(container)).toBe('loaded')
    expect(link.textContent).toContain(PUBLIC_AD.label)
    expect(link.getAttribute('href')).toBe(
      buildAdClickUrl({ adId: PUBLIC_AD.id, locale: 'ar', slot: SLOT }),
    )
    expect(link.getAttribute('rel')).toBe('sponsored noopener')

    const image = container.querySelector('img')
    const source = container.querySelector('source')

    expect(image?.getAttribute('src')).toBe(PUBLIC_AD.desktopImageUrl)
    expect(image?.getAttribute('alt')).toBe(PUBLIC_AD.desktopAlt)
    expect(source?.getAttribute('srcset')).toBe(PUBLIC_AD.mobileImageUrl)
    expect(source?.getAttribute('media')).toBeTruthy()
  })

  it('renders a desktop-only creative without a mobile source', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        ads: [
          {
            id: 7,
            desktopAlt: 'Desktop only',
            desktopImageUrl: 'https://cdn.example.com/desktop-only.webp',
            label: 'Ad',
            link: 'https://example.com/offers',
            weight: 1,
          },
        ],
      }),
    )

    const { container } = render(<AdDeliveryClient locale="fr" slot={SLOT} />)
    await screen.findByRole('link')

    const image = container.querySelector('img')

    expect(image?.getAttribute('src')).toBe('https://cdn.example.com/desktop-only.webp')
    expect(image?.getAttribute('alt')).toBe('Desktop only')
    expect(container.querySelector('source')).toBeNull()
  })

  it('renders a mobile-only creative as the fallback image', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        ads: [
          {
            id: 8,
            label: 'Ad',
            link: 'https://example.com/offers',
            mobileAlt: 'Mobile only',
            mobileImageUrl: 'https://cdn.example.com/mobile-only.webp',
            weight: 1,
          },
        ],
      }),
    )

    const { container } = render(<AdDeliveryClient locale="fr" slot={SLOT} />)
    await screen.findByRole('link')

    const image = container.querySelector('img')

    expect(image?.getAttribute('src')).toBe('https://cdn.example.com/mobile-only.webp')
    expect(image?.getAttribute('alt')).toBe('Mobile only')
    expect(container.querySelector('source')).toBeNull()
  })

  it('ignores a malformed ad with no creative at all', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        ads: [
          {
            id: 9,
            label: 'Ad',
            link: 'https://example.com/offers',
            weight: 1,
          },
        ],
      }),
    )

    const { container } = render(<AdDeliveryClient locale="fr" slot={SLOT} />)

    await waitFor(() => expect(stateOf(container)).toBe('empty'))
    expect(container.querySelector('img')).toBeNull()
  })

  it('ignores private fields present in a malformed API response', async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        ads: [
          {
            ...PUBLIC_AD,
            advertiserContact: 'private@example.com',
            internalName: 'SECRET-INTERNAL-NAME',
            notes: 'SECRET-NOTES',
          },
        ],
      }),
    )

    const { container } = render(<AdDeliveryClient locale="ar" slot={SLOT} />)

    await screen.findByRole('link')

    for (const secret of [
      'private@example.com',
      'SECRET-INTERNAL-NAME',
      'SECRET-NOTES',
    ]) {
      expect(container.innerHTML).not.toContain(secret)
    }
  })

  it('collapses without crashing when no ad is eligible', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ads: [] }))

    const { container } = render(<AdDeliveryClient locale="ar" slot={SLOT} />)

    await waitFor(() => expect(stateOf(container)).toBe('empty'))
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('a')).toBeNull()
  })

  it.each([
    ['a non-OK response', () => fetchMock.mockResolvedValue(new Response('', { status: 503 }))],
    ['invalid JSON', () => fetchMock.mockResolvedValue(new Response('not json'))],
    ['an unexpected payload', () => fetchMock.mockResolvedValue(jsonResponse({ ads: 'nope' }))],
    ['a network failure', () => fetchMock.mockRejectedValue(new Error('offline'))],
  ])('collapses on %s', async (_label, arrange) => {
    arrange()

    const { container } = render(<AdDeliveryClient locale="ar" slot={SLOT} />)

    await waitFor(() => expect(stateOf(container)).toBe('empty'))
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('a')).toBeNull()
  })

  it('renders a house ad only when enabled and the slot is empty', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ads: [] }))
    const houseAd = { href: '/fr/advertise', label: 'Advertise with us' }

    const enabled = render(
      <AdDeliveryClient houseAd={houseAd} locale="fr" slot={SLOT} />,
    )
    const houseLink = await screen.findByRole('link')

    expect(houseLink.textContent).toBe(houseAd.label)
    expect(houseLink.getAttribute('href')).toBe(houseAd.href)

    cleanup()

    const disabled = render(<AdDeliveryClient locale="fr" slot={SLOT} />)

    await waitFor(() => expect(stateOf(disabled.container)).toBe('empty'))
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('ignores a response that arrives after unmount', async () => {
    let resolveFetch: (response: Response) => void = () => undefined
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve
      }),
    )

    const view = render(<AdDeliveryClient locale="ar" slot={SLOT} />)

    view.unmount()

    await act(async () => {
      resolveFetch(jsonResponse({ ads: [PUBLIC_AD] }))
      await Promise.resolve()
    })

    expect(document.body.textContent).not.toContain(PUBLIC_AD.label)
  })
})
