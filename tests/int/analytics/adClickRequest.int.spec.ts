import { describe, expect, it } from 'vitest'

import { SLOT } from '../ads/delivery/fixtures'
import { buildAdClickUrl, parseAdClickRequest } from '@/features/ads/lib/adClickRequest'

const validQuery = () =>
  new URLSearchParams({
    locale: 'fr',
    slot: SLOT,
    category: 'morocco news',
    page: '/fr/articles/market?utm_source=newsletter',
  })

describe('ad click URL', () => {
  it('builds a local redirect URL with only routing metadata', () => {
    const url = buildAdClickUrl({
      adId: 42,
      category: 'morocco news',
      locale: 'fr',
      pagePath: '/fr/articles/market?utm_source=newsletter',
      slot: SLOT,
    })

    expect(url).toBe(
      '/api/ads/42/click?locale=fr&slot=in-article-1&category=morocco+news&page=%2Ffr%2Farticles%2Fmarket',
    )
  })

  it('parses the ad id and validated routing metadata', () => {
    const result = parseAdClickRequest('42', validQuery())

    expect(result).toEqual({
      ok: true,
      value: {
        adId: 42,
        category: 'morocco news',
        locale: 'fr',
        pagePath: '/fr/articles/market',
        slot: SLOT,
      },
    })
  })

  it('ignores destination parameters so the URL cannot be tampered with', () => {
    const params = validQuery()
    params.set('url', 'https://evil.example/steal')
    params.set('destination', 'https://evil.example/steal')
    params.set('redirect', 'https://evil.example/steal')
    params.set('to', 'https://evil.example/steal')

    const result = parseAdClickRequest('42', params)

    expect(result.ok).toBe(true)
    expect(JSON.stringify(result)).not.toContain('evil')
  })

  it('rejects invalid ad ids', () => {
    for (const id of ['abc', '-1', '1.2', '', '99999999999999999999']) {
      expect(parseAdClickRequest(id, validQuery()).ok).toBe(false)
    }
  })

  it('rejects invalid slots and locales', () => {
    const badSlot = validQuery()
    badSlot.set('slot', 'not-a-slot')
    expect(parseAdClickRequest('42', badSlot).ok).toBe(false)

    const badLocale = validQuery()
    badLocale.set('locale', 'de')
    expect(parseAdClickRequest('42', badLocale).ok).toBe(false)
  })

  it('keeps only a normalized page path', () => {
    const params = validQuery()
    params.set('page', 'https://evil.example/path?x=1')

    const result = parseAdClickRequest('42', params)

    expect(result.ok).toBe(true)
    if (!result.ok) return

    expect(result.value.pagePath).toBeUndefined()
  })
})
