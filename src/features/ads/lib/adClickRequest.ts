import type { AdSlotKey } from '@/features/ads/content/adsRegistry'
import type { Locale } from '@/i18n/routing'

import { parseAdRequest } from './adRequest'

export type AdClickRequest = {
  adId: number
  category?: string
  locale: Locale
  pagePath?: string
  slot: AdSlotKey
}

export type AdClickRequestResult =
  | { ok: true; value: AdClickRequest }
  | { ok: false; error: string }

export type AdClickUrlInput = {
  adId: string | number
  category?: string
  locale: Locale
  pagePath?: string
  slot: AdSlotKey
}

const MAX_CATEGORY_LENGTH = 200

/** Click analytics only needs a pathname, never a full URL or query string. */
const pagePathOnly = (value: string | undefined): string | undefined => {
  const raw = value?.trim()
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return undefined

  try {
    const pathname = new URL(raw, 'https://click.invalid').pathname

    return pathname || undefined
  } catch {
    return undefined
  }
}

/**
 * Builds a same-origin click URL. The destination is deliberately absent: the
 * redirect route resolves it from the ad record using the path id.
 */
export function buildAdClickUrl({
  adId,
  category,
  locale,
  pagePath,
  slot,
}: AdClickUrlInput): string {
  const params = new URLSearchParams({ locale, slot })
  const cleanCategory = category?.trim()
  const cleanPagePath = pagePathOnly(pagePath)

  if (cleanCategory) params.set('category', cleanCategory)
  if (cleanPagePath) params.set('page', cleanPagePath)

  return `/api/ads/${encodeURIComponent(String(adId))}/click?${params.toString()}`
}

/** Parses only routing metadata. Destination parameters are never read. */
export function parseAdClickRequest(
  id: string,
  params: URLSearchParams,
): AdClickRequestResult {
  if (!/^\d+$/.test(id)) return { ok: false, error: 'Invalid ad id.' }

  const adId = Number(id)
  if (!Number.isSafeInteger(adId) || adId <= 0) {
    return { ok: false, error: 'Invalid ad id.' }
  }

  const request = parseAdRequest(params)
  if (!request.ok) return request

  const category = request.value.category
  if (category && category.length > MAX_CATEGORY_LENGTH) {
    return { ok: false, error: 'Invalid category.' }
  }

  const pagePath = pagePathOnly(params.get('page') ?? undefined)

  return {
    ok: true,
    value: {
      adId,
      ...(category ? { category } : {}),
      locale: request.value.locale,
      ...(pagePath ? { pagePath } : {}),
      slot: request.value.slot,
    },
  }
}
