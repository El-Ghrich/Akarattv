import { describe, expect, it } from 'vitest'

import { buildSearchRequestUrl, parseSearchRequest } from '@/features/search/lib/searchRequest'

describe('parseSearchRequest', () => {
  it('parses a valid query and locale', () => {
    expect(parseSearchRequest(new URLSearchParams({ q: 'logement', locale: 'fr' }))).toEqual({
      ok: true,
      value: { limit: 8, locale: 'fr', q: 'logement' },
    })
  })

  it('trims query and caps limit', () => {
    expect(
      parseSearchRequest(new URLSearchParams({ q: '  casa  ', locale: 'ar', limit: '99' })),
    ).toEqual({
      ok: true,
      value: { limit: 20, locale: 'ar', q: 'casa' },
    })
  })

  it('rejects short, missing, or oversized queries', () => {
    expect(parseSearchRequest(new URLSearchParams({ q: 'a', locale: 'fr' })).ok).toBe(false)
    expect(parseSearchRequest(new URLSearchParams({ locale: 'fr' })).ok).toBe(false)
    expect(parseSearchRequest(new URLSearchParams({ q: 'a'.repeat(101), locale: 'fr' })).ok).toBe(
      false,
    )
  })

  it('rejects unsupported locale', () => {
    expect(parseSearchRequest(new URLSearchParams({ q: 'test', locale: 'en' }))).toEqual({
      ok: false,
      error: 'Unsupported locale.',
    })
  })
})

describe('buildSearchRequestUrl', () => {
  it('builds a search URL', () => {
    expect(buildSearchRequestUrl({ locale: 'ar', q: 'سكن' })).toBe(
      '/api/search?locale=ar&q=%D8%B3%D9%83%D9%86',
    )
  })
})
