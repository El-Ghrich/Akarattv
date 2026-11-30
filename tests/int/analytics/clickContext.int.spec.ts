import { describe, expect, it } from 'vitest'

import {
  consentGrantedFromCookie,
  deviceClassFromUserAgent,
  pagePathFromClickRequest,
} from '@/features/analytics/server/clickContext'

describe('server-side click context', () => {
  it('classifies devices from the user agent without storing it', () => {
    expect(deviceClassFromUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe('mobile')
    expect(deviceClassFromUserAgent('Mozilla/5.0 (Linux; Android 14)')).toBe('mobile')
    expect(deviceClassFromUserAgent('Mozilla/5.0 (iPad; CPU OS 17_0)')).toBe('tablet')
    expect(deviceClassFromUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('desktop')
    expect(deviceClassFromUserAgent(null)).toBe('desktop')
  })

  it('prefers a normalized page path over the referrer', () => {
    expect(
      pagePathFromClickRequest({
        pagePath: '/fr/articles/market?utm_source=newsletter',
        referer: 'https://example.com/ar/articles/other',
        origin: 'https://example.com',
      }),
    ).toBe('/fr/articles/market')
  })

  it('falls back to the same-origin referrer pathname only', () => {
    expect(
      pagePathFromClickRequest({
        referer: 'https://example.com/ar/articles/market?x=1',
        origin: 'https://example.com',
      }),
    ).toBe('/ar/articles/market')
    expect(
      pagePathFromClickRequest({
        referer: 'https://evil.example/track',
        origin: 'https://example.com',
      }),
    ).toBe('/')
    expect(pagePathFromClickRequest({ origin: 'https://example.com' })).toBe('/')
  })

  it('does not record internal paths', () => {
    expect(
      pagePathFromClickRequest({
        pagePath: '/api/ads/42/click',
        referer: 'https://example.com/fr/articles/market',
        origin: 'https://example.com',
      }),
    ).toBe('/')
  })

  it('only grants click logging from the first-party consent cookie', () => {
    expect(consentGrantedFromCookie('akarat-consent=granted; other=1')).toBe(true)
    expect(consentGrantedFromCookie('akarat-consent=denied')).toBe(false)
    expect(consentGrantedFromCookie('other=1')).toBe(false)
    expect(consentGrantedFromCookie(null)).toBe(false)
  })
})
