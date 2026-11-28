import { CONTENT_TAGS } from '@/shared/lib/cacheTags'

import type { AdRequest } from './adRequest'

/** CDN copies are deliberately short-lived; editorial saves purge the tag. */
export const AD_CACHE_SECONDS = 60

export const AD_CACHE_CONTROL = `public, s-maxage=${AD_CACHE_SECONDS}, stale-while-revalidate=300`

export const AD_CACHE_TAGS: string[] = [CONTENT_TAGS.ads]

/** Key parts are stable across call sites; arguments already form the cache key. */
export function adCacheKeyParts({ category, locale, slot }: AdRequest): string[] {
  return ['ads', slot, locale, ...(category?.trim() ? [category.trim()] : [])]
}
