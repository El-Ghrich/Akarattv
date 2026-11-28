import { routing, type Locale } from '@/i18n/routing'

import { isAdSlotKey } from './adCreativeValidation'
import type { AdSlotKey } from '@/features/ads/content/adsRegistry'

export type AdRequest = {
  category?: string
  locale: Locale
  slot: AdSlotKey
}

export type AdRequestResult =
  | { ok: true; value: AdRequest }
  | { ok: false; error: string }

export const isLocale = (value: string): value is Locale =>
  (routing.locales as readonly string[]).includes(value)

/** Public query input is untrusted: validate it before it reaches a query. */
export function parseAdRequest(params: URLSearchParams): AdRequestResult {
  const rawSlot = params.get('slot')?.trim() ?? ''
  const rawLocale = params.get('locale')?.trim() ?? ''

  if (!isAdSlotKey(rawSlot)) {
    return { ok: false, error: 'Unknown ad slot.' }
  }

  if (!isLocale(rawLocale)) {
    return { ok: false, error: 'Unsupported locale.' }
  }

  const category = params.get('category')?.trim() ?? ''

  return {
    ok: true,
    value: category
      ? { category, locale: rawLocale, slot: rawSlot }
      : { locale: rawLocale, slot: rawSlot },
  }
}

/** The client never guesses the endpoint shape; both sides share this builder. */
export function buildAdRequestUrl({ category, locale, slot }: AdRequest): string {
  const params = new URLSearchParams({ locale, slot })

  if (category?.trim()) params.set('category', category.trim())

  return `/api/ads?${params.toString()}`
}
