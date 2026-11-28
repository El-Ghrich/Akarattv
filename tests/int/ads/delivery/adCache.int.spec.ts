import { describe, expect, it } from 'vitest'

import {
  AD_CACHE_CONTROL,
  AD_CACHE_SECONDS,
  AD_CACHE_TAGS,
  adCacheKeyParts,
} from '@/features/ads/lib/adCache'
import { CONTENT_TAGS, revalidationTags } from '@/shared/lib/cacheTags'

describe('ad delivery cache contract', () => {
  it('keeps CDN responses for about 60 seconds', () => {
    expect(AD_CACHE_SECONDS).toBe(60)
    expect(AD_CACHE_CONTROL).toContain(`s-maxage=${AD_CACHE_SECONDS}`)
    expect(AD_CACHE_CONTROL).toContain('stale-while-revalidate=')
  })

  it('allows shared caches only', () => {
    expect(AD_CACHE_CONTROL).toMatch(/^public\b/)
    expect(AD_CACHE_CONTROL).not.toMatch(/no-store|private|no-cache/)
  })

  it('uses the same tag as the collection revalidation hooks', () => {
    expect(AD_CACHE_TAGS).toContain(CONTENT_TAGS.ads)
    expect(revalidationTags.ad).toEqual(expect.arrayContaining(AD_CACHE_TAGS))
  })

  it('keys cached responses by slot, locale and category', () => {
    const withCategory = adCacheKeyParts({
      category: 'economy',
      locale: 'ar',
      slot: 'top-banner',
    })
    const withoutCategory = adCacheKeyParts({ locale: 'ar', slot: 'top-banner' })

    expect(withCategory).toEqual(['ads', 'top-banner', 'ar', 'economy'])
    expect(withoutCategory).toEqual(['ads', 'top-banner', 'ar'])
  })

  it('does not let different slots or locales share a cache key', () => {
    const ar = adCacheKeyParts({ locale: 'ar', slot: 'top-banner' })
    const fr = adCacheKeyParts({ locale: 'fr', slot: 'top-banner' })
    const otherSlot = adCacheKeyParts({ locale: 'ar', slot: 'sidebar' })

    expect(ar).not.toEqual(fr)
    expect(ar).not.toEqual(otherSlot)
  })
})
