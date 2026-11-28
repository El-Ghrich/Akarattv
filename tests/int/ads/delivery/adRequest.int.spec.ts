import { describe, expect, it } from 'vitest'

import { SLOT } from './fixtures'
import { buildAdRequestUrl, parseAdRequest } from '@/features/ads/lib/adRequest'

describe('ad delivery request parsing', () => {
  it('parses a complete valid request', () => {
    const result = parseAdRequest(
      new URLSearchParams({ category: 'economy', locale: 'ar', slot: SLOT }),
    )

    expect(result).toEqual({
      ok: true,
      value: { category: 'economy', locale: 'ar', slot: SLOT },
    })
  })

  it('treats a blank category as absent', () => {
    const result = parseAdRequest(
      new URLSearchParams({ category: '   ', locale: 'fr', slot: SLOT }),
    )

    expect(result).toEqual({
      ok: true,
      value: { locale: 'fr', slot: SLOT },
    })
  })

  it('decodes an encoded category slug', () => {
    const result = parseAdRequest(
      new URLSearchParams({ category: 'santé publique', locale: 'fr', slot: SLOT }),
    )

    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.category).toBe('santé publique')
  })

  it('ignores unknown query parameters', () => {
    const result = parseAdRequest(
      new URLSearchParams({ locale: 'ar', slot: SLOT, utm_source: 'newsletter' }),
    )

    expect(result).toEqual({ ok: true, value: { locale: 'ar', slot: SLOT } })
  })

  it('rejects a missing or unknown slot', () => {
    const missing = parseAdRequest(new URLSearchParams({ locale: 'ar' }))
    const unknown = parseAdRequest(new URLSearchParams({ locale: 'ar', slot: 'not-a-slot' }))

    expect(missing.ok).toBe(false)
    expect(unknown.ok).toBe(false)
    if (!missing.ok) expect(missing.error).toEqual(expect.any(String))
    if (!unknown.ok) expect(unknown.error).toEqual(expect.any(String))
  })

  it('rejects an unsupported locale', () => {
    const result = parseAdRequest(new URLSearchParams({ locale: 'en', slot: SLOT }))

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toEqual(expect.any(String))
  })

  it('builds a URL with encoded category and omitted optional params', () => {
    const withCategory = new URL(
      buildAdRequestUrl({ category: 'santé publique', locale: 'fr', slot: SLOT }),
      'https://example.com',
    )
    const withoutCategory = new URL(
      buildAdRequestUrl({ locale: 'ar', slot: SLOT }),
      'https://example.com',
    )

    expect(withCategory.pathname).toBe('/api/ads')
    expect(withCategory.searchParams.get('category')).toBe('santé publique')
    expect(withCategory.searchParams.get('locale')).toBe('fr')
    expect(withCategory.searchParams.get('slot')).toBe(SLOT)

    expect(withoutCategory.searchParams.has('category')).toBe(false)
    expect(withoutCategory.searchParams.get('locale')).toBe('ar')
  })
})
