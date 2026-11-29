import { unstable_cache } from 'next/cache'
import { getPayload, type Payload } from 'payload'

import config from '@/payload.config'
import type { Locale } from '@/i18n/routing'

import { AD_CACHE_SECONDS, AD_CACHE_TAGS, adCacheKeyParts } from './adCache'
import { buildAdEligibilityWhere } from './adEligibilityQuery'
import type { AdRequest } from './adRequest'
import { toPublicAd, type PublicAd } from './adPayloadMapper'

export type GetEligibleAdsOptions = {
  now?: Date
  /** Injected by tests that need a real database without the shared cache. */
  payload?: Payload
}

const resolveCategoryIDs = async (
  payload: Payload,
  category: string,
  locale: Locale,
): Promise<number[]> => {
  const result = await payload.find({
    collection: 'categories',
    depth: 0,
    fallbackLocale: false,
    limit: 1,
    locale,
    // This is trusted server code: ads and advertisers are admin-only in
    // Payload, but the result is reduced to the public DTO before it leaves.
    overrideAccess: true,
    where: { slug: { equals: category } },
  })

  return result.docs.map((doc) => doc.id)
}

const fetchEligibleAds = async (
  input: AdRequest,
  options: GetEligibleAdsOptions,
): Promise<PublicAd[]> => {
  const payload = options.payload ?? (await getPayload({ config }))
  const now = options.now ?? new Date()
  const categoryIDs = input.category
    ? await resolveCategoryIDs(payload, input.category, input.locale)
    : undefined

  const result = await payload.find({
    collection: 'ads',
    depth: 2,
    fallbackLocale: false,
    limit: 100,
    // Load every translation, including populated Media.alt values. The DTO
    // mapper still prefers the requested locale and falls back only when that
    // locale is missing; with `locale: input.locale`, `fallbackLocale: false`
    // strips an alt that was authored in another language and the whole ad
    // silently disappears from delivery.
    locale: 'all',
    overrideAccess: true,
    where: buildAdEligibilityWhere({
      categoryIDs,
      locale: input.locale,
      now,
      slot: input.slot,
    }) as never,
  })

  return result.docs
    .map((doc) => toPublicAd(doc as unknown, input.locale))
    .filter((ad): ad is PublicAd => ad !== null)
}

/**
 * `unstable_cache` is the pattern used by the rest of this codebase. The route
 * handler calls this helper; the page itself never reads ads during render.
 */
const getCachedEligibleAds = unstable_cache(
  async (input: AdRequest, timeBucket: number): Promise<PublicAd[]> =>
    fetchEligibleAds(input, { now: new Date(timeBucket * AD_CACHE_SECONDS * 1000) }),
  ['ad-delivery', ...adCacheKeyParts({ locale: 'ar', slot: 'top-banner' })],
  {
    revalidate: AD_CACHE_SECONDS,
    tags: [...AD_CACHE_TAGS],
  },
)

export async function getEligibleAds(
  input: AdRequest,
  options: GetEligibleAdsOptions = {},
): Promise<PublicAd[]> {
  if (options.payload || options.now) return fetchEligibleAds(input, options)

  // A coarse bucket keeps the cache key stable for the whole CDN window.
  const timeBucket = Math.floor(Date.now() / (AD_CACHE_SECONDS * 1000))

  return getCachedEligibleAds(input, timeBucket)
}
